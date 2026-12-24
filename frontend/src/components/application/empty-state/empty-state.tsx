// Из Untitled UI взяты только каркас и тексты: значки и фоны тянули новую библиотеку и тысячи строк
import type { ComponentPropsWithRef } from "react";
import { createContext, useContext } from "react";
import { cx } from "@/utils/cx";

interface RootContextProps {
  /** Scales the whole empty state — the header icon or illustration, the heading and description type, the avatar decorations, and the spacing between the sections. Read by every sub-component through context. */
  size?: "sm" | "md" | "lg";
}

const RootContext = createContext<RootContextProps>({ size: "lg" });

interface RootProps extends ComponentPropsWithRef<"div">, RootContextProps {}

const Root = ({ size = "lg", ...props }: RootProps) => {
  return (
    <RootContext.Provider value={{ size }}>
      <div
        {...props}
        className={cx(
          "mx-auto flex w-full max-w-lg flex-col items-center justify-center",
          props.className,
        )}
      />
    </RootContext.Provider>
  );
};

interface HeaderProps extends ComponentPropsWithRef<"div"> {}

const Header = (props: HeaderProps) => {
  return <header {...props} className={cx("relative mb-5", props.className)} />;
};

const Content = (props: ComponentPropsWithRef<"div">) => {
  const { size } = useContext(RootContext);

  return (
    <main
      {...props}
      className={cx(
        "z-10 mb-6 flex w-full max-w-88 flex-col items-center justify-center gap-1",
        (size === "md" || size === "lg") && "mb-8 gap-2",
        props.className,
      )}
    />
  );
};

const Footer = (props: ComponentPropsWithRef<"div">) => {
  return <footer {...props} className={cx("z-10 flex gap-3", props.className)} />;
};

const Title = (props: ComponentPropsWithRef<"h1">) => {
  const { size } = useContext(RootContext);

  return (
    <h1
      {...props}
      className={cx(
        "text-md font-semibold text-primary",
        size === "md" && "text-lg font-semibold",
        size === "lg" && "text-xl font-semibold",
        props.className,
      )}
    />
  );
};

const Description = (props: ComponentPropsWithRef<"p">) => {
  const { size } = useContext(RootContext);

  return (
    <p
      {...props}
      className={cx(
        "text-center text-sm text-tertiary",
        size === "lg" && "text-md",
        props.className,
      )}
    />
  );
};

const EmptyState = Root as typeof Root & {
  Title: typeof Title;
  Header: typeof Header;
  Footer: typeof Footer;
  Content: typeof Content;
  Description: typeof Description;
};

EmptyState.Title = Title;
EmptyState.Header = Header;
EmptyState.Footer = Footer;
EmptyState.Content = Content;
EmptyState.Description = Description;

export { EmptyState };
