export type Kind = "house" | "stadium" | "library" | "mall" | "capitol";

// порядок важен: public/index.html это вход приложения, а не картинка, docs/logo.svg не текст
const criteria: Array<[Kind, RegExp]> = [
  ["capitol", /(^|\/)(README\.md|main\.\w+|index\.html|\w*Application\.kt)$/],
  ["mall", /\.(png|jpe?g|gif|webp|svg|ico|woff2?)$|(^|\/)(public|static|assets)\//i],
  ["stadium", /(\.(test|spec)\.|Test\.\w+$|(^|\/)(test|tests|__tests__)\/|test-setup)/],
  ["library", /(^|\/)docs\/|\.(md|mdx|adoc|txt)$|(^|\/)LICENSE$/i],
];

export function kindOf(path: string): Kind {
  return criteria.find(([, pattern]) => pattern.test(path))?.[0] ?? "house";
}
