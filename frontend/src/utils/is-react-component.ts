import type React from "react";

// Файл из Untitled UI переписан без any: при обновлении кита эту версию нужно сохранить
export function isReactComponent<P>(
  component: React.ComponentType<P> | React.ReactNode,
): component is React.ComponentType<P> {
  if (typeof component === "function") return true;
  // forwardRef это объект, а не функция; готовый JSX-элемент отличается меткой типа
  return (
    typeof component === "object" &&
    component !== null &&
    "$$typeof" in component &&
    String(component.$$typeof) === "Symbol(react.forward_ref)"
  );
}
