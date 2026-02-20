import type { ButtonHTMLAttributes } from "react";
import "./button.css";

type ButtonBaseProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
};

export function ButtonBase({
  variant = "primary",
  className,
  ...rest
}: ButtonBaseProps) {
  const normalizedClassName = className
    ? `btn btn--${variant} ${className}`
    : `btn btn--${variant}`;

  return <button className={normalizedClassName} {...rest} />;
}
