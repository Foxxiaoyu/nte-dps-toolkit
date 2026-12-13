//! Durable identities and application events. No timestamp/amount matching.
use super::{Attribution, Change, Damage, MessageKey, SkillCatalog, effect_index_for_source};
use crate::engine::model::{
    CharacterInfo, Hit, HitCharacterSource, HitDirection, direct_damage_category,
};
use crate::engine::parser::DamageDisplayType;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct MessageIdentity {
    pub generation: String,
    pub connection: String,
    pub channel: u32,
    // Decimal strings preserve all bits in JS and persisted JSON consumers.
    pub message: String,
    pub timestamp_bits: String,
}

impl MessageIdentity {
    pub fn new(generation: String, connection: String, key: MessageKey) -> Self {
        Self {
            generation,
            connection,
            channel: key.channel,
            message: key.message.to_string(),
            timestamp_bits: key.timestamp_bits.to_string(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Evidence {
    pub message: MessageIdentity,
    pub target_ordinal: usize,
    pub component_ordinal: usize,
    pub source: super::ActorRef,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub request_source: Option<super::ActorRef>,
    pub target: super::ActorRef,
    pub display_type: i32,
    pub attribution: super::Attribution,
    pub current_hp_bits: u32,
    pub hp_before_request_bits: Option<u32>,
    pub max_hp_at_request_bits: Option<u32>,
    /// Derived rule application, independently checked against server HP
    /// continuity. Absent in old archives and unverified observations.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hp_adjustment: Option<super::HpAdjustment>,
}

#[derive(Clone, Debug)]
pub struct Projection {
    pub identity: MessageIdentity,
    pub hits: Vec<Hit>,
    pub quarantined: bool,
}

pub fn project(
    change: Change,
    generation: &str,
    connection: &str,
    capture_timestamp: f64,
    characters: &HashMap<u32, CharacterInfo>,
    include_incoming: bool,
) -> Projection {
    let identity = MessageIdentity::new(generation.into(), connection.into(), change.key);
    let hits = change
        .rows
        .iter()
        .filter_map(|row| {
            to_hit(
                row,
                &identity,
                capture_timestamp,
                characters,
                include_incoming,
            )
        })
        .collect();
    Projection {
        identity,
        hits,
        quarantined: matches!(change.conflict, Some(super::Error::ConflictingSettlement)),
    }
}

// Before packet capture stored DamageTypeEX, archives kept the matched effect
// index. Enrich only the selected round in memory, before rebuilding indexes.
// Remove this read path when pre-DamageTypeEX archives are retired.
pub(crate) fn restore_packet_effects<'a>(
    hits: impl Iterator<Item = &'a mut Hit>,
) -> Result<(), &'static str> {
    let mut missing = hits
        .filter_map(|hit| {
            let index = hit.gameplay_effect_index?;
            (hit.direction.is_outgoing()
                && hit.damage_attribute.is_none()
                && matches!(
                    hit.exact.as_ref()?.attribution,
                    Attribution::ExactRequestAssetGroup | Attribution::SkillUnresolved
                ))
            .then_some((hit, index))
        })
        .peekable();
    if missing.peek().is_none() {
        return Ok(());
    }
    let catalog = SkillCatalog::bundled()?;
    let mut v8_connections = HashSet::new();
    let mut pending = Vec::new();
    for (hit, index) in missing {
        let mapped_index = effect_index_for_source(Some(hit.char_id), index);
        let Some(effect) = catalog.mechanics.get(&mapped_index) else {
            continue;
        };
        if effect.owner.is_some_and(|owner| owner != hit.char_id) {
            continue;
        }
        if let Some(name) = &hit.gameplay_effect_name {
            if name != &effect.effect_name {
                continue;
            }
        } else {
            let Ok(skill) = catalog.skill(hit.char_id, std::iter::once(Some(index))) else {
                continue;
            };
            hit.gameplay_effect_name = Some(effect.effect_name.clone());
            hit.ability_name = Some(skill.key.clone());
            hit.damage_name.clone_from(&skill.name);
            if let Some(evidence) = &mut hit.exact {
                evidence.attribution = Attribution::ExactRequestAssetGroup;
            }
        }
        if let Some(label) = &effect.display_name
            && hit
                .damage_component
                .as_deref()
                .is_some_and(|name| name.starts_with("GE "))
        {
            hit.damage_component = Some(label.clone());
        }
        if let Some(attribute) = effect.attribute_for_version(None) {
            restore_attribute(hit, attribute);
            // Old archives omit the request version. Only a v8-exclusive Nitsa
            // effect on this connection can disambiguate her two ultimate hits.
            if hit.char_id == 1078
                && matches!(mapped_index, 7258 | 7371 | 7372)
                && let Some(key) = packet_connection(hit)
            {
                v8_connections.insert(key);
            }
        } else if let Some(attribute) = effect.damage_attribute {
            pending.push((hit, attribute));
        }
    }
    for (hit, attribute) in pending {
        if packet_connection(hit).is_some_and(|key| v8_connections.contains(&key)) {
            restore_attribute(hit, attribute);
        }
    }
    Ok(())
}

fn packet_connection(hit: &Hit) -> Option<(&str, &str)> {
    let message = &hit.exact.as_ref()?.message;
    Some((&message.generation, &message.connection))
}

fn restore_attribute(hit: &mut Hit, attribute: &str) {
    hit.damage_attribute = Some(attribute.to_owned());
    if hit.attack_type.is_none() {
        hit.attack_type = direct_damage_category(Some(attribute)).map(str::to_owned);
    }
}

fn to_hit(
    row: &Damage,
    identity: &MessageIdentity,
    time: f64,
    characters: &HashMap<u32, CharacterInfo>,
    include_incoming: bool,
) -> Option<Hit> {
    let source = row
        .request_source
        .as_ref()
        .unwrap_or(&row.source)
        .character_id()
        .filter(|id| characters.contains_key(id));
    let target = row
        .target
        .character_id()
        .filter(|id| characters.contains_key(id));
    let (role, direction) = if let Some(id) = source {
        (Some(id), HitDirection::Outgoing)
    } else if let Some(id) = target {
        (Some(id), HitDirection::Incoming)
    } else {
        (None, HitDirection::Unknown)
    };
    if direction.is_incoming() && !include_incoming {
        return None;
    }
    let character = role.and_then(|id| characters.get(&id));
    let special = DamageDisplayType::try_from(row.display_type)
        .ok()
        .and_then(|d| d.damage_name().map(|name| (name, d.attack_type())));
    let attribute = if direction.is_outgoing() {
        row.damage_attribute.as_deref()
    } else {
        None
    };
    let hp = f64::from(f32::from_bits(row.current_hp_bits));
    let before = row
        .hp_before_request_bits
        .map(|v| f64::from(f32::from_bits(v)));
    let maximum = row
        .max_hp_at_request_bits
        .map(|v| f64::from(f32::from_bits(v)));
    // Internal legacy numeric slots use an explicit -1 unknown sentinel. API
    // readers consult exact evidence and emit null; never expose this as HP.
    let target_id = format!(
        "wire:{}:{}:{}",
        identity.generation,
        identity.connection,
        serde_json::to_string(&row.target).ok()?
    );
    Some(Hit {
        timestamp: time,
        char_id: role.unwrap_or(0),
        char_name: character
            .map(|c| c.name_zh.clone())
            .unwrap_or_else(|| "Unknown".into()),
        char_known: character.is_some(),
        damage: f64::from(row.damage),
        byte_offset: 0,
        bit_shift: 0,
        char_source: if character.is_some() {
            HitCharacterSource::Packet
        } else {
            HitCharacterSource::Unknown
        },
        direction,
        target_hp_before: before.unwrap_or(-1.0),
        target_hp_after: hp,
        target_max_hp: maximum.unwrap_or(-1.0),
        max_hp_reduction: row
            .hp_adjustment
            .as_ref()
            .map_or(0.0, super::HpAdjustment::reduction),
        target_hp_percent: maximum
            .filter(|v| *v > 0.0)
            .map(|v| hp / v * 100.0)
            .unwrap_or(-1.0),
        target_id: Some(target_id),
        target_name: None,
        target_name_en: None,
        target_name_ja: None,
        target_monster_id: None,
        target_context: vec!["exact_settlement_reference".into()],
        gameplay_effect_index: if row.effect_candidates.len() == 1 {
            row.effect_candidates.first().copied()
        } else {
            None
        },
        gameplay_effect_name: row.effect_name.clone(),
        ability_name: row.skill_key.clone(),
        damage_name: special
            .map(|s| s.0.to_owned())
            .or_else(|| row.skill_name.clone()),
        damage_component: (special.is_none() || row.display_type == 22)
            .then(|| row.mechanic.clone())
            .flatten(),
        attack_type: special
            .map_or_else(|| direct_damage_category(attribute), |s| s.1)
            .map(str::to_owned),
        damage_attribute: attribute.map(str::to_owned),
        follow_up_damage: row
            .hp_adjustment
            .as_ref()
            .map_or(0.0, |a| a.additional_loss(row.current_hp_bits)),
        follow_up_timestamp: None,
        follow_up_damage_name: row
            .hp_adjustment
            .as_ref()
            .map(|_| "Max HP scaling loss".to_owned()),
        follow_up_attack_type: None,
        follow_up_damage_attribute: None,
        reconciled_overkill_damage: None,
        plugin_snapshot: None,
        wire_event: None,
        exact: Some(Evidence {
            message: identity.clone(),
            target_ordinal: row.target_ordinal,
            component_ordinal: row.component_ordinal,
            source: row.source.clone(),
            request_source: row.request_source.clone(),
            target: row.target.clone(),
            display_type: row.display_type,
            attribution: row.attribution.clone(),
            current_hp_bits: row.current_hp_bits,
            hp_before_request_bits: row.hp_before_request_bits,
            max_hp_at_request_bits: row.max_hp_at_request_bits,
            hp_adjustment: row.hp_adjustment.clone(),
        }),
    })
}
