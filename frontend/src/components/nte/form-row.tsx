import { useId, type ReactNode } from "react";

export function FormRow({
  label,
  description,
  children,
  inline = false,
  htmlFor,
}: {
  label: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  inline?: boolean;
  htmlFor?: string;
}) {
  const id = useId();
  return (
    <div
      className={inline ? "ui-switch-row" : "ui-form-row"}
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={description ? `${id}-description` : undefined}
    >
      <div
        className={
          inline
            ? "flex w-full items-center justify-between gap-4"
            : "ui-form-row-layout"
        }
      >
        <div>
          {htmlFor ? (
            <label
              className="ui-form-label cursor-pointer"
              htmlFor={htmlFor}
              id={`${id}-label`}
            >
              {label}
            </label>
          ) : (
            <div className="ui-form-label" id={`${id}-label`}>
              {label}
            </div>
          )}
          {description ? (
            <p className="ui-form-description" id={`${id}-description`}>
              {description}
            </p>
          ) : null}
        </div>
        <div className="ui-form-control">{children}</div>
      </div>
    </div>
  );
}
