import React from "react";
import { View } from "react-native";
import { Picker } from "../../components/Picker";
import TextField from "../../components/TextField";
import Button from "../../components/Button";
import LabelSmall from "../../components/text/LabelSmall";
import BodyMedium from "../../components/text/BodyMedium";
import type { Definition } from "../postMatchQuestions";
import type { PrivateAnswers } from "../../models/ScoutReportMeta";

export function PrivatePostMatchQuestions({
  definition,
  answers,
  onChange,
}: {
  definition: Definition;
  answers: PrivateAnswers["answers"];
  onChange: (answers: PrivateAnswers["answers"]) => void;
}) {
  if (!definition.questions.length) return null;
  return (
    <View style={{ gap: 16 }}>
      <LabelSmall>Team questions</LabelSmall>
      <BodyMedium>Answers are visible only to your team.</BodyMedium>
      {definition.questions.map((q) => {
        const value = answers[q.id];
        const put = (answer: string | number | string[] | undefined) => {
          const next = { ...answers };
          if (answer === undefined) delete next[q.id];
          else next[q.id] = answer;
          onChange(next);
        };
        const multiple = q.kind === "Multiple Select";
        const selected = Array.isArray(value) ? value : [];
        return (
          <View key={q.id} style={{ gap: 8 }}>
            <LabelSmall>{q.title + (q.required ? " *" : "")}</LabelSmall>
            {!!q.hint && <BodyMedium>{q.hint}</BodyMedium>}
            {q.kind === "Short Answer Text" ? (
              <TextField
                value={typeof value === "string" ? value : ""}
                multiline
                onChangeText={(text) => put(text.slice(0, 10000))}
              />
            ) : q.kind === "Rating" ? (
              <View style={{ gap: 6 }}>
                <BodyMedium>{value ?? "Not answered"}</BodyMedium>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button
                    variant="secondary"
                    onPress={() =>
                      put(
                        Math.max(
                          q.minimum,
                          typeof value === "number" ? value - 1 : q.minimum,
                        ),
                      )
                    }
                  >
                    −
                  </Button>
                  <Button
                    variant="secondary"
                    onPress={() =>
                      put(
                        Math.min(
                          q.maximum,
                          typeof value === "number" ? value + 1 : q.minimum,
                        ),
                      )
                    }
                  >
                    +
                  </Button>
                </View>
              </View>
            ) : (
              <Picker
                style="inset-picker"
                multiSelect={multiple}
                options={q.options.map((o) => ({
                  label: o.label,
                  description: o.hint,
                  value: o.id,
                  disabled:
                    multiple &&
                    !selected.includes(o.id) &&
                    selected.length >= q.maximum,
                }))}
                selected={
                  multiple ? selected : typeof value === "string" ? value : ""
                }
                onChange={(id) => {
                  if (!multiple) put(id);
                  else {
                    const next = selected.includes(id)
                      ? selected.filter((s) => s !== id)
                      : [...selected, id];
                    put(next.length ? next : undefined);
                  }
                }}
              />
            )}
            {!q.required && value !== undefined && (
              <Button variant="secondary" onPress={() => put(undefined)}>
                Clear answer
              </Button>
            )}
          </View>
        );
      })}
    </View>
  );
}
