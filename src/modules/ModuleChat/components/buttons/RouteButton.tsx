import type { ButtonHTMLAttributes } from "react";
import { ButtonBase } from "./ButtonBase";

type RouteButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
};

export function RouteButton(props: RouteButtonProps) {
  const { className, variant = "primary", ...rest } = props;
  const normalizedClassName = className ? `route-button ${className}` : "route-button";

  return <ButtonBase className={normalizedClassName} variant={variant} {...rest} />;
}
