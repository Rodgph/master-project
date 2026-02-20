import type { HTMLAttributes, ReactNode } from "react";

type RouteHeaderProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
};

export function RouteHeader({ children, ...rest }: RouteHeaderProps) {
  return <header {...rest}>{children}</header>;
}

