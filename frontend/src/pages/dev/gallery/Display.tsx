import { Badge, BadgeWithDot, filledColors } from "@/components/base/badges/badges";
import { badgeTypes, type BadgeColors } from "@/components/base/badges/badge-types";
import { Block } from "../Block";

const colors = Object.keys(filledColors) as BadgeColors[];
const sizes = ["sm", "md", "lg"] as const;

export function Display() {
  return (
    <>
      {Object.values(badgeTypes).map((type) => (
        <Block key={type} title={`Бейдж ${type}`}>
          {sizes.map((size) => (
            <div key={size} className="flex flex-wrap items-center gap-2">
              {(type === "modern" ? (["gray"] as const) : colors).map((color) => (
                <Badge key={color} type={type} size={size} color={color as "gray"}>
                  {color}
                </Badge>
              ))}
            </div>
          ))}
        </Block>
      ))}
      <Block title="Бейдж с точкой">
        <div className="flex flex-wrap items-center gap-2">
          {colors.map((color) => (
            <BadgeWithDot key={color} color={color as "gray"}>
              {color}
            </BadgeWithDot>
          ))}
        </div>
      </Block>
    </>
  );
}
