import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, palette, sizes } from "../../colors";
import { type Form } from "../../forms/model";
import Button from "../../components/Button";
import { Picker } from "../../components/Picker";
import { Icon } from "../../components/Icon";
import BodyMedium from "../../components/text/BodyMedium";
import LabelSmall from "../../components/text/LabelSmall";
import Heading1Small from "../../components/text/Heading1Small";
import TitleMedium from "../../components/text/TitleMedium";

export const LOVAT_MODE = "lovat";

export function formMode(id: string) {
  return "form:" + id;
}

export function formTargetLabel(target: Form["target"]) {
  return target === "team"
    ? "Team scouting"
    : target === "match"
      ? "Match scouting"
      : "Alliance scouting";
}

export function CollectionModePicker({
  forms,
  activeForm,
  onChange,
  disabled = false,
  loading = false,
  onManageForms,
  directory = false,
  onOpen,
}: {
  forms: readonly Form[];
  activeForm?: Form;
  onChange: (form?: Form) => void;
  disabled?: boolean;
  loading?: boolean;
  onManageForms?: () => void;
  directory?: boolean;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  // A captured version remains selectable while its response is being edited.
  const available =
    activeForm && !forms.some((f) => f.id === activeForm.id)
      ? [activeForm, ...forms]
      : forms;
  const selected = activeForm
    ? formMode(activeForm.id)
    : directory
      ? ""
      : LOVAT_MODE;
  const options = [
    { value: LOVAT_MODE, label: "Lovat", description: "Match scouting" },
    ...available.map((f) => ({
      value: formMode(f.id),
      label: f.name,
      description: formTargetLabel(f.target),
    })),
  ];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Switch scouting mode"
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        onPress={() => {
          setOpen(true);
          onOpen?.();
        }}
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 16,
          paddingVertical: 8,
          gap: 12,
          borderRadius: sizes["radius/control"],
          borderColor: palette["color/border/subtle"],
          borderWidth: 1,
          backgroundColor: pressed
            ? palette["color/bg/control-press"]
            : colors.secondaryContainer.default,
        })}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <LabelSmall color={colors.body.default}>
            {activeForm
              ? formTargetLabel(activeForm.target)
              : directory
                ? "Choose a form"
                : "Match scouting"}
          </LabelSmall>
          <Heading1Small numberOfLines={1}>
            {activeForm?.name ?? (directory ? "Custom forms" : "Lovat")}
          </Heading1Small>
        </View>
        <Icon name="chevron_down" size={20} />
      </Pressable>
      <Modal
        transparent
        animationType="fade"
        visible={open}
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          accessible={false}
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)" }}
          onPress={() => setOpen(false)}
        />
        <SafeAreaView
          edges={["left", "right", "bottom"]}
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            maxHeight: "75%",
            backgroundColor: colors.background.default,
            borderTopLeftRadius: sizes["radius/control"],
            borderTopRightRadius: sizes["radius/control"],
            paddingHorizontal: 24,
            paddingTop: 20,
          }}
        >
          <TitleMedium>Scouting mode</TitleMedium>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 12, paddingVertical: 16 }}
          >
            <Picker
              style="inset-picker"
              options={options}
              selected={selected}
              onChange={(value) => {
                setOpen(false);
                if (value === selected) return;
                onChange(available.find((f) => formMode(f.id) === value));
              }}
            />
            {onManageForms && (
              <Button
                filled={false}
                onPress={() => {
                  setOpen(false);
                  onManageForms();
                }}
              >
                Manage forms and pending uploads
              </Button>
            )}
            {available.length === 0 && (
              <BodyMedium>
                {loading ? "Loading forms…" : "No open forms available."}
              </BodyMedium>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
