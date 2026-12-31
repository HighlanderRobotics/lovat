import { useState } from "react";
import { View } from "react-native";
import Button from "../../components/Button";
import { Picker, type PickerOption } from "../../components/Picker";
import TextField from "../../components/TextField";
import Heading1Small from "../../components/text/Heading1Small";
import BodyMedium from "../../components/text/BodyMedium";
import LabelSmall from "../../components/text/LabelSmall";

/** A compact selected row and searchable list, shared by every schedule. */
export function SchedulePicker({
  label,
  options,
  selected,
  onChange,
  emptyTitle = "No assignments found",
  emptyDescription,
}: {
  label: string;
  options: PickerOption<string>[];
  selected: string;
  onChange: (value: string) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const selectedOption = options.find((option) => option.value === selected);
  const showList = expanded || !selectedOption;
  const query = search.trim().toLowerCase();
  const visibleOptions = showList
    ? options.filter(
        (option) =>
          !query ||
          option.label.toLowerCase().includes(query) ||
          option.description?.toLowerCase().includes(query),
      )
    : [selectedOption];

  if (!options.length)
    return (
      <View style={{ alignItems: "center", gap: 8, paddingVertical: 24 }}>
        <Heading1Small style={{ textAlign: "center" }}>
          {emptyTitle}
        </Heading1Small>
        {!!emptyDescription && (
          <BodyMedium style={{ textAlign: "center" }}>
            {emptyDescription}
          </BodyMedium>
        )}
      </View>
    );

  return (
    <View style={{ gap: 8 }}>
      <LabelSmall>{label}</LabelSmall>
      {showList && options.length > 5 && (
        <TextField
          placeholder={"Search " + label.toLowerCase()}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
        />
      )}
      {visibleOptions.length ? (
        <Picker
          style="inset-picker"
          options={visibleOptions}
          selected={selected}
          onChange={(value) => {
            onChange(value);
            setSearch("");
            setExpanded(false);
          }}
        />
      ) : (
        <BodyMedium>No results.</BodyMedium>
      )}
      {!showList && options.length > 1 && (
        <Button
          filled={false}
          onPress={() => setExpanded(true)}
          density="compact"
        >
          Change {label.toLowerCase()}
        </Button>
      )}
      {showList && selectedOption && (
        <Button
          filled={false}
          onPress={() => {
            setSearch("");
            setExpanded(false);
          }}
          density="compact"
        >
          Cancel
        </Button>
      )}
    </View>
  );
}
