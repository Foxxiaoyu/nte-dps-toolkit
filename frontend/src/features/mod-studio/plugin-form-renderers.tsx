import { createContext, useContext, useId, useMemo, useState } from "react";
import {
  JsonForms,
  JsonFormsDispatch,
  useJsonForms,
  withJsonFormsControlProps,
  withJsonFormsLayoutProps,
} from "@jsonforms/react";
import {
  createDefaultValue,
  coreReducer,
  update,
  generateDefaultUISchema,
  rankWith,
  uiTypeIs,
  type ControlProps,
  type JsonFormsCore,
  type JsonSchema,
  type Layout,
  type LayoutProps,
  type UISchemaElement,
} from "@jsonforms/core";
import { FormRow } from "@/components/nte/form-row";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/form-controls";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PluginForm } from "@/lib/tauri/generated/PluginForm";
import { t, tf } from "@/lib/i18n";

type DeclarativeValidationError = NonNullable<JsonFormsCore["errors"]>[number];
type JsonFormsAjv = NonNullable<JsonFormsCore["ajv"]>;

function jsonValueEquals(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (
    typeof left !== "object" ||
    typeof right !== "object" ||
    left === null ||
    right === null
  ) {
    return false;
  }
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((item, index) => jsonValueEquals(item, right[index]))
    );
  }
  const leftKeys = Object.keys(left as Record<string, unknown>);
  const rightKeys = Object.keys(right as Record<string, unknown>);
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every(
      (key) =>
        Object.hasOwn(right, key) &&
        jsonValueEquals(
          (left as Record<string, unknown>)[key],
          (right as Record<string, unknown>)[key],
        ),
    )
  );
}

function matchesSchemaType(type: string, value: unknown): boolean {
  switch (type) {
    case "null":
      return value === null;
    case "boolean":
      return typeof value === "boolean";
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "array":
      return Array.isArray(value);
    case "object":
      return (
        typeof value === "object" && value !== null && !Array.isArray(value)
      );
    default:
      return true;
  }
}

/**
 * Pure-JS JSON Schema evaluator used for JsonForms rule conditions and field
 * validation so AJV never invokes `new Function()` (CSP without `unsafe-eval`).
 */
function matchesJsonSchema(schema: unknown, value: unknown): boolean {
  if (typeof schema === "boolean") return schema;
  if (typeof schema !== "object" || schema === null) return true;
  const node = schema as JsonSchema & {
    const?: unknown;
    exclusiveMinimum?: number;
    exclusiveMaximum?: number;
    not?: JsonSchema;
  };
  if (node.type !== undefined) {
    const allowed = Array.isArray(node.type) ? node.type : [node.type];
    if (!allowed.some((item) => matchesSchemaType(item, value))) return false;
  }
  if ("const" in node && !jsonValueEquals(value, node.const)) return false;
  if (
    Array.isArray(node.enum) &&
    !node.enum.some((item) => jsonValueEquals(value, item))
  ) {
    return false;
  }
  if (typeof value === "number") {
    if (node.minimum !== undefined && value < node.minimum) return false;
    if (node.maximum !== undefined && value > node.maximum) return false;
    if (
      typeof node.exclusiveMinimum === "number" &&
      value <= node.exclusiveMinimum
    ) {
      return false;
    }
    if (
      typeof node.exclusiveMaximum === "number" &&
      value >= node.exclusiveMaximum
    ) {
      return false;
    }
  }
  if (typeof value === "string") {
    if (node.minLength !== undefined && value.length < node.minLength) {
      return false;
    }
    if (node.maxLength !== undefined && value.length > node.maxLength) {
      return false;
    }
  }
  if (Array.isArray(value)) {
    if (node.minItems !== undefined && value.length < node.minItems) {
      return false;
    }
    if (node.maxItems !== undefined && value.length > node.maxItems) {
      return false;
    }
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (
      Array.isArray(node.required) &&
      node.required.some((key) => record[key] === undefined)
    ) {
      return false;
    }
    if (node.properties) {
      for (const [key, propSchema] of Object.entries(node.properties)) {
        if (
          record[key] !== undefined &&
          !matchesJsonSchema(propSchema, record[key])
        ) {
          return false;
        }
      }
    }
  }
  if (node.not !== undefined && matchesJsonSchema(node.not, value)) {
    return false;
  }
  if (
    Array.isArray(node.allOf) &&
    !node.allOf.every((item) => matchesJsonSchema(item, value))
  ) {
    return false;
  }
  if (
    Array.isArray(node.anyOf) &&
    !node.anyOf.some((item) => matchesJsonSchema(item, value))
  ) {
    return false;
  }
  if (
    Array.isArray(node.oneOf) &&
    node.oneOf.filter((item) => matchesJsonSchema(item, value)).length !== 1
  ) {
    return false;
  }
  return true;
}

function collectDeclarativeErrors(
  schema: JsonSchema | undefined,
  value: unknown,
  instancePath: string,
  errors: DeclarativeValidationError[],
): void {
  if (!schema || typeof schema !== "object") return;
  const pushError = (
    path: string,
    keyword: string,
    message: string,
    parentSchema: JsonSchema = schema,
  ) => {
    errors.push({
      instancePath: path,
      schemaPath: `#/${keyword}`,
      keyword,
      params: {},
      message,
      parentSchema,
    });
  };
  if (value === undefined || value === null) return;

  if (schema.type === "integer") {
    if (typeof value !== "number" || !Number.isInteger(value)) {
      pushError(instancePath, "type", t("Must be an integer"));
      return;
    }
  } else if (schema.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      pushError(instancePath, "type", t("Invalid value"));
      return;
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      pushError(
        instancePath,
        "minimum",
        tf("Value must be at least {}", [String(schema.minimum)]),
      );
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      pushError(
        instancePath,
        "maximum",
        tf("Value must be at most {}", [String(schema.maximum)]),
      );
    }
  }

  if (schema.type === "string" && typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      pushError(instancePath, "minLength", t("Required"));
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      pushError(instancePath, "maxLength", t("Invalid value"));
    }
  }

  if (
    typeof value === "object" &&
    !Array.isArray(value) &&
    (schema.type === "object" || schema.properties || schema.required)
  ) {
    const record = value as Record<string, unknown>;
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) {
        const propValue = record[key];
        const missing =
          propValue === undefined || propValue === null || propValue === "";
        if (missing) {
          pushError(
            `${instancePath}/${key}`,
            "required",
            t("Required"),
            schema.properties?.[key] ?? schema,
          );
        }
      }
    }
    if (schema.properties) {
      for (const [key, propSchema] of Object.entries(schema.properties)) {
        collectDeclarativeErrors(
          propSchema,
          record[key],
          `${instancePath}/${key}`,
          errors,
        );
      }
    }
  }

  if (Array.isArray(value) && schema.items && !Array.isArray(schema.items)) {
    const itemSchema = schema.items as JsonSchema;
    for (let index = 0; index < value.length; index += 1) {
      collectDeclarativeErrors(
        itemSchema,
        value[index],
        `${instancePath}/${index}`,
        errors,
      );
    }
  }
}

function validatePluginFormData(
  schema: JsonSchema,
  data: unknown,
): DeclarativeValidationError[] {
  const errors: DeclarativeValidationError[] = [];
  collectDeclarativeErrors(schema, data, "", errors);
  return errors;
}

const CSP_SAFE_AJV: JsonFormsAjv = {
  errors: null,
  validate(schema: unknown, data: unknown): boolean {
    return matchesJsonSchema(schema, data);
  },
  compile(schema: unknown) {
    const validateFn = ((data: unknown) => {
      const ok = matchesJsonSchema(schema, data);
      validateFn.errors = ok
        ? null
        : [
            {
              instancePath: "",
              schemaPath: "#",
              keyword: "type",
              params: {},
              message: "Invalid value",
            },
          ];
      return ok;
    }) as ((data: unknown) => boolean) & {
      errors: DeclarativeValidationError[] | null;
    };
    validateFn.errors = null;
    return validateFn;
  },
} as unknown as JsonFormsAjv;

const Actions = createContext<{
  form: PluginForm;
  capturing: boolean;
  translate: (key: string) => string;
  invoke: (id: string, data?: unknown) => void;
} | null>(null);

function useActions() {
  const context = useContext(Actions);
  if (!context)
    throw new Error("Plugin form renderer requires its action owner");
  return context;
}

const LayoutRenderer = withJsonFormsLayoutProps(
  ({ uischema, schema, path, visible, enabled, renderers }: LayoutProps) => {
    const { translate } = useActions();
    if (!visible || (uischema.options?.dev && !import.meta.env.DEV))
      return null;
    const layout = uischema as Layout & { label?: string };
    const children = (
      <div
        className={
          uischema.type === "HorizontalLayout"
            ? "flex flex-wrap items-center gap-2"
            : uischema.type === "Group"
              ? "space-y-1"
              : "space-y-4"
        }
      >
        {layout.elements.map((element, index) => (
          <JsonFormsDispatch
            key={index}
            schema={schema}
            uischema={element}
            path={path}
            enabled={enabled}
            renderers={renderers}
          />
        ))}
      </div>
    );
    if (uischema.type !== "Group") return children;
    return (
      <Card size="sm" className="gap-0">
        <CardHeader className="flex flex-row items-center justify-between border-b">
          <CardTitle>{translate(layout.label ?? "")}</CardTitle>
          {uischema.options?.dev && <Badge variant="outline">{t("dev")}</Badge>}
        </CardHeader>
        <CardContent className="pt-2">{children}</CardContent>
      </Card>
    );
  },
);

const ButtonRenderer = withJsonFormsLayoutProps(
  ({ uischema, enabled, visible }: LayoutProps) => {
    const { form, capturing, translate, invoke } = useActions();
    const jsonforms = useJsonForms();
    const action = form.actions.find(
      (item) => item.id === uischema.options?.action,
    );
    if (!visible || !action || (action.dev && !import.meta.env.DEV))
      return null;
    const invalid =
      uischema.options?.validate &&
      ((jsonforms.core?.errors?.length ?? 0) > 0 ||
        (jsonforms.core?.additionalErrors?.length ?? 0) > 0);
    return (
      <Button
        variant={uischema.options?.primary ? "default" : "outline"}
        disabled={!enabled || invalid || (action.requiresIdle && capturing)}
        onClick={() => invoke(action.id)}
      >
        {translate(action.label)}
      </Button>
    );
  },
);

const ControlRenderer = withJsonFormsControlProps((props: ControlProps) => {
  const {
    data,
    path,
    handleChange,
    schema,
    rootSchema,
    visible,
    enabled,
    label,
    errors,
    renderers,
  } = props;
  const { form, capturing, translate, invoke } = useActions();
  const jsonforms = useJsonForms();
  const controlId = useId();
  if (!visible) return null;
  if (schema.type === "object")
    return (
      <JsonFormsDispatch
        schema={schema}
        uischema={generateDefaultUISchema(schema)}
        path={path}
        enabled={enabled}
        renderers={renderers}
      />
    );
  if (schema.type === "array") {
    const items = (data ?? []) as unknown[];
    const itemSchema = schema.items as JsonSchema;
    return (
      <FormRow label={translate(label)}>
        <div className="space-y-3">
          {items.map((_, index) => (
            <div key={index} className="space-y-2 rounded-lg border p-3">
              <JsonFormsDispatch
                schema={itemSchema}
                uischema={generateDefaultUISchema(itemSchema)}
                path={`${path}.${index}`}
                enabled={enabled}
                renderers={renderers}
              />
              <Button
                variant="outline"
                disabled={!enabled}
                onClick={() =>
                  handleChange(
                    path,
                    items.filter((_, current) => current !== index),
                  )
                }
              >
                {t("Remove")}
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            disabled={!enabled}
            onClick={() =>
              handleChange(path, [
                ...items,
                createDefaultValue(itemSchema, rootSchema),
              ])
            }
          >
            {t("Add")}
          </Button>
          {errors && (
            <p role="alert" className="text-xs text-destructive">
              {errors}
            </p>
          )}
        </div>
      </FormRow>
    );
  }
  const choices =
    schema.oneOf?.map((item) => ({
      value: item.const,
      title: item.title ?? String(item.const),
    })) ?? schema.enum?.map((value) => ({ value, title: String(value) }));
  let input;
  if (choices) {
    const selected = choices.findIndex((item) => item.value === data);
    input = (
      <NativeSelect
        id={controlId}
        aria-label={translate(label)}
        aria-invalid={Boolean(errors) || undefined}
        disabled={!enabled}
        value={selected < 0 ? "" : String(selected)}
        onChange={(event) =>
          handleChange(
            path,
            event.target.value === ""
              ? undefined
              : choices[Number(event.target.value)].value,
          )
        }
      >
        <option value="">{t("Select")}</option>
        {choices.map((item, index) => (
          <option key={index} value={index}>
            {translate(item.title)}
          </option>
        ))}
      </NativeSelect>
    );
  } else if (schema.type === "boolean") {
    input = (
      <Switch
        id={controlId}
        aria-label={translate(label)}
        aria-invalid={Boolean(errors) || undefined}
        disabled={
          !enabled ||
          (capturing &&
            form.actions.some(
              (action) =>
                action.id === props.uischema.options?.action &&
                action.requiresIdle,
            ))
        }
        checked={data === true}
        onCheckedChange={(value) => {
          const action = props.uischema.options?.action;
          if (action) {
            const next = coreReducer(
              jsonforms.core!,
              update(path, () => value),
            ).data;
            invoke(action, next);
          } else handleChange(path, value);
        }}
      />
    );
  } else if (schema.type === "number" || schema.type === "integer") {
    input = (
      <NumericSchemaInput
        id={controlId}
        label={translate(label)}
        invalid={Boolean(errors)}
        disabled={!enabled}
        integer={schema.type === "integer"}
        min={schema.minimum}
        max={schema.maximum}
        value={data}
        onCommit={(next) => handleChange(path, next)}
      />
    );
  } else {
    input = (
      <Input
        id={controlId}
        aria-label={translate(label)}
        aria-invalid={Boolean(errors) || undefined}
        disabled={!enabled}
        type="text"
        value={data ?? ""}
        onChange={(event) => handleChange(path, event.target.value)}
      />
    );
  }
  return (
    <FormRow
      htmlFor={controlId}
      inline={schema.type === "boolean"}
      label={translate(label)}
      description={
        schema.description ? translate(schema.description) : undefined
      }
    >
      <div className="space-y-1">
        {input}
        {errors && (
          <p role="alert" className="text-xs text-destructive">
            {errors}
          </p>
        )}
      </div>
    </FormRow>
  );
});

const renderers = [
  ...["VerticalLayout", "HorizontalLayout", "Group"].map((type) => ({
    tester: rankWith(1, uiTypeIs(type)),
    renderer: LayoutRenderer,
  })),
  { tester: rankWith(1, uiTypeIs("Control")), renderer: ControlRenderer },
  { tester: rankWith(1, uiTypeIs("Button")), renderer: ButtonRenderer },
];

function NumericSchemaInput({
  id,
  label,
  invalid,
  disabled,
  integer,
  min,
  max,
  value,
  onCommit,
}: {
  id: string;
  label: string;
  invalid: boolean;
  disabled: boolean;
  integer: boolean;
  min?: number;
  max?: number;
  value: unknown;
  onCommit: (next: number | undefined) => void;
}) {
  const externalText =
    typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      id={id}
      aria-label={label}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      type="number"
      step={integer ? 1 : "any"}
      min={min}
      max={max}
      value={draft ?? externalText}
      onChange={(event) => {
        const raw = event.target.value;
        if (raw === "") {
          setDraft(null);
          onCommit(undefined);
          return;
        }
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          setDraft(null);
          onCommit(parsed);
        } else {
          setDraft(raw);
        }
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

export function PluginFormRenderer({
  form,
  data,
  disabled,
  capturing,
  translate,
  invoke,
  onChange,
}: {
  form: PluginForm;
  data: unknown;
  disabled: boolean;
  capturing: boolean;
  translate: (key: string) => string;
  invoke: (id: string, data?: unknown) => void;
  onChange: (data: unknown) => void;
}) {
  const schema = form.schema as JsonSchema;
  const additionalErrors = useMemo(
    () => validatePluginFormData(schema, data),
    [schema, data],
  );
  return (
    <Actions.Provider value={{ form, capturing, translate, invoke }}>
      <JsonForms
        schema={schema}
        uischema={form.uischema as UISchemaElement}
        data={data}
        renderers={renderers}
        ajv={CSP_SAFE_AJV}
        validationMode="NoValidation"
        additionalErrors={additionalErrors}
        readonly={disabled}
        onChange={({ data }) => onChange(data)}
      />
    </Actions.Provider>
  );
}
