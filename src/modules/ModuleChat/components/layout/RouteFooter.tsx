import type { HTMLAttributes, ReactNode } from "react";

type RouteFooterProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
};

export function RouteFooter({ children, ...rest }: RouteFooterProps) {
  return <footer {...rest}>{children}</footer>;
}

