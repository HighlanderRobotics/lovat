import React from "react";
import { Pressable, View } from "react-native";
import { IconButton as MagnoliaIconButton } from "@highlanderrobotics/magnolia-react-native/v2";
import { Icon } from "./Icon";

type IconButtonProps = {
  icon: string;
  label: string;
  color?: string;
  size?: number;
  disabled?: boolean;
  onPress?: () => void;
  ref?: React.Ref<React.ComponentRef<typeof Pressable>>;
};

export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  label,
  color,
  size,
  disabled,
  onPress,
  ref,
}) => {
  return (
    <View style={{ margin: -10 }}>
      <MagnoliaIconButton
        variant="tertiary"
        label={label}
        onPress={onPress}
        disabled={disabled}
        // Magnolia forwards the ref to the Pressable host; RN 0.88 changed
        // its type name after the library's declarations were published.
        ref={
          ref as unknown as React.ComponentProps<
            typeof MagnoliaIconButton
          >["ref"]
        }
        icon={<Icon name={icon} color={color} size={size} />}
      />
    </View>
  );
};
