import { v2Tokens } from "@highlanderrobotics/magnolia-tokens/v2";
import React, { ComponentProps, useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import {
  Button as MagnoliaButton,
  MagnoliaProvider,
  Text,
} from "@highlanderrobotics/magnolia-react-native/v2";
import { colors, palette } from "../colors";
import BodyMedium from "./text/BodyMedium";
import { renderButtonContent } from "./buttonContent";

type ButtonProps = {
  variant?: "primary" | "secondary" | "danger";
  filled?: boolean;
  disabled?: boolean;
  density?: "comfortable" | "compact";
  children: React.ReactNode;
  loadingChildren?: React.ReactNode;
  onPress?: () => void | Promise<void>;
  flex?: number;
  style?: ComponentProps<typeof MagnoliaButton>["style"];
};

const Button: React.FC<ButtonProps> = ({
  variant = "secondary",
  filled = true,
  disabled = false,
  density = "comfortable",
  children,
  onPress,
  flex,
  loadingChildren,
  style,
}) => {
  const [promise, setPromise] = React.useState<Promise<void> | null>(null);

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  useEffect(() => {
    if (promise) {
      setLoading(true);

      promise
        .catch((e) => {
          setError(e.message);
        })
        .finally(() => {
          setLoading(false);

          setPromise(null);
        });
    }
  }, [promise]);

  const effectivelyDisabled = disabled || loading;
  const sizes = v2Tokens.density[density];
  const foreground =
    filled && variant === "primary"
      ? palette["color/fg/on-accent"]
      : filled && variant === "danger"
        ? palette["color/fg/on-danger"]
        : !filled && variant === "primary"
          ? palette["color/fg/accent"]
          : palette["color/fg/primary"];

  return (
    <>
      {error && (
        <View
          style={{
            alignItems: "stretch",
            marginBottom: 8,
          }}
        >
          <BodyMedium color={colors.danger.default}>{error}</BodyMedium>
        </View>
      )}
      <MagnoliaProvider density={density} fontFamily="Roboto_400Regular">
        <MagnoliaButton
          variant={filled ? variant : "tertiary"}
          size={density === "comfortable" ? "large" : "medium"}
          style={[{ alignSelf: "stretch", flex }, style]}
          disabled={effectivelyDisabled}
          accessibilityState={{ disabled: effectivelyDisabled }}
          aria-busy={loading}
          iconOnly
          onPress={() => {
            if (onPress) {
              setError(null);
              const result = onPress();
              if (result instanceof Promise) setPromise(result);
            }
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              paddingHorizontal: sizes["pad/control-x"],
              maxWidth: "100%",
              flexShrink: 1,
              minHeight: 28,
            }}
          >
            {loading && <ActivityIndicator color={foreground} />}
            {renderButtonContent(
              loading ? (loadingChildren ?? children) : children,
              (label, key) => (
                <Text
                  key={key}
                  style={{
                    includeFontPadding: false,
                    fontFamily: "Roboto_500Medium",
                    fontSize:
                      sizes[
                        density === "comfortable"
                          ? "type/label/size"
                          : "type/label/sm/size"
                      ],
                    lineHeight:
                      sizes[
                        density === "comfortable"
                          ? "type/label/line"
                          : "type/label/sm/line"
                      ],
                    color: foreground,
                    flexShrink: 1,
                    textAlign: "center",
                  }}
                >
                  {label}
                </Text>
              ),
            )}
          </View>
        </MagnoliaButton>
      </MagnoliaProvider>
    </>
  );
};

export default Button;
