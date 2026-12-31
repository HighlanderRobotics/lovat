import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, ScrollView, View } from "react-native";
import {
  Stack,
  router,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { v4 as uuid } from "uuid";
import Button from "../../lib/components/Button";
import TextField from "../../lib/components/TextField";
import BodyMedium from "../../lib/components/text/BodyMedium";
import Heading1Small from "../../lib/components/text/Heading1Small";
import LabelSmall from "../../lib/components/text/LabelSmall";
import { Picker } from "../../lib/components/Picker";
import { NavBar } from "../../lib/components/NavBar";
import { IconButton } from "../../lib/components/IconButton";
import { colors } from "../../lib/colors";
import {
  useScouterStore,
  useTeamStore,
  useTournamentStore,
} from "../../lib/storage/userStores";
import { CollectionModePicker } from "../../lib/collection/ui/CollectionModePicker";
import { ManualTargetSelection } from "../../lib/collection/ui/ManualTargetSelection";
import { FormScheduleSelection } from "../../lib/forms/FormScheduleSelection";
import {
  formTarget,
  type SelectionDetails,
} from "../../lib/collection/selectionDetails";
import {
  complete,
  type Answers,
  type Catalog,
  type Form,
  type Pending,
  type Target,
} from "../../lib/forms/model";
import {
  enqueue,
  flush,
  loadCatalog,
  pending,
  scope,
} from "../../lib/forms/storage";
import { PhotoAnswer } from "../../lib/forms/PhotoAnswer";
import { useUrlPrefix } from "../../lib/lovatAPI/lovatAPI";

export default function Forms() {
  const owner = useTeamStore((s) => s.number);
  const code = useTeamStore((s) => s.code);
  const scout = useScouterStore((s) => s.value);
  const event = useTournamentStore((s) => s.value);
  const origin = useUrlPrefix((s) => s.urlPrefix);
  const { formId } = useLocalSearchParams<{ formId?: string }>();
  if (!owner || !code || !scout || !event)
    return (
      <BodyMedium>Choose a scouting team and tournament first.</BodyMedium>
    );
  return (
    <FormScreen
      key={JSON.stringify([owner, scout.uuid, event.key, origin, code])}
      event={event.key}
      eventLabel={event.date.split("-")[0] + " " + event.name}
      scout={scout.uuid}
      initialId={typeof formId === "string" ? formId : undefined}
    />
  );
}

function FormScreen({
  event,
  eventLabel,
  scout,
  initialId,
}: {
  event: string;
  eventLabel: string;
  scout: string;
  initialId?: string;
}) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [offline, setOffline] = useState(false);
  const [message, setMessage] = useState("");
  const [queued, setQueued] = useState<Pending[]>([]);
  const [form, setForm] = useState<Form>();
  const [manual, setManual] = useState(false);
  const [details, setDetails] = useState<SelectionDetails | null>(null);
  const [captureTarget, setCaptureTarget] = useState<Target | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectionVersion, setSelectionVersion] = useState(0);
  const initial = useRef(initialId);
  const refreshing = useRef(false);
  const submitting = useRef(false);
  const currentScope = scope();

  const refresh = async () => {
    if (!currentScope || refreshing.current) return;
    refreshing.current = true;
    setMessage("");
    try {
      setQueued(await pending(currentScope));
      try {
        const loaded = await loadCatalog(currentScope, event);
        setCatalog(loaded.catalog);
        setOffline(loaded.offline);
        if (initial.current) {
          const selected = loaded.catalog.forms.find(
            (f) => f.id === initial.current,
          );
          if (selected) setForm(selected);
          initial.current = undefined;
        }
      } catch {
        setCatalog(undefined);
        setMessage("Forms unavailable. Connect to download your team's forms.");
      }
      setQueued(await flush(currentScope));
    } finally {
      refreshing.current = false;
    }
  };
  useFocusEffect(
    useCallback(() => {
      void refresh().catch((e) => setMessage(e.message));
    }, [event, scout]),
  );

  // Catalog changes may revoke a form or replace its revision. Update the
  // selection before capture, but never replace the version of an open response.
  useEffect(() => {
    if (!form || captureTarget) return;
    const latest = catalog?.forms.find((f) => f.id === form.id);
    if (latest?.revision !== form.revision) {
      setForm(latest);
      setDetails(null);
      setSelectionVersion((v) => v + 1);
    }
  }, [form, captureTarget, catalog]);

  const leave = useCallback(() => {
    if (busy) return;
    if (!captureTarget) {
      if (router.canGoBack()) router.back();
      else router.replace("/home");
      return;
    }
    Alert.alert("Discard response?", "Unsaved answers will be lost.", [
      { text: "Keep editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          setCaptureTarget(null);
          setAnswers({});
          setDetails(null);
          setSelectionVersion((v) => v + 1);
        },
      },
    ]);
  }, [busy, captureTarget]);

  useFocusEffect(
    useCallback(() => {
      if (!captureTarget) return;
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          leave();
          return true;
        },
      );
      return () => subscription.remove();
    }, [captureTarget, leave]),
  );

  const open = (selected?: Form) => {
    if (!selected) {
      leave();
      return;
    }
    setForm(selected);
    setManual(false);
    setDetails(null);
    setCaptureTarget(null);
    setAnswers({});
    setMessage("");
    setSelectionVersion((v) => v + 1);
  };
  const target = form && formTarget(form.target, details);
  const start = () => {
    if (!form || !target) return;
    // Snapshot the target and form revision before recording answers.
    setCaptureTarget(target);
    setAnswers({});
    setId(uuid());
    setMessage("");
  };
  const submit = async () => {
    if (
      !currentScope ||
      !form ||
      submitting.current ||
      !captureTarget ||
      !complete(form, answers)
    )
      return;
    submitting.current = true;
    setBusy(true);
    try {
      await enqueue(currentScope, {
        formId: form.id,
        name: form.name,
        submission: {
          id,
          revision: form.revision,
          tournamentKey: event,
          ...captureTarget,
          answers,
        },
      });
      setQueued(await pending(currentScope));
      setCaptureTarget(null);
      setAnswers({});
      setDetails(null);
      setSelectionVersion((v) => v + 1);
      // New responses use the current version, never change the captured one.
      setForm(catalog?.forms.find((f) => f.id === form.id));
      setMessage("Response saved on this device.");
      const rest = await flush(currentScope);
      setQueued(rest);
      setMessage(
        rest.some((item) => item.submission.id === id)
          ? "Response saved on this device. Retry pending uploads when connected."
          : "Response submitted.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{ animation: "fade", gestureEnabled: !captureTarget && !busy }}
      />
      <NavBar
        title={captureTarget ? (form?.name ?? "Form") : "Collection"}
        left={<IconButton icon="arrow_back_ios" label="Back" onPress={leave} />}
      />
      <SafeAreaView edges={["left", "right", "bottom"]} style={{ flex: 1 }}>
        <View
          style={{
            flex: 1,
            alignSelf: "center",
            width: "100%",
            maxWidth: 568,
            paddingHorizontal: 24,
            paddingTop: 16,
            paddingBottom: 16,
            gap: 16,
          }}
        >
          {!captureTarget && (
            <CollectionModePicker
              forms={catalog?.forms ?? []}
              activeForm={form}
              directory
              disabled={busy}
              onChange={open}
            />
          )}
          <ScrollView
            key={captureTarget ? "questions" : "target"}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              gap: 16,
              paddingVertical: 12,
            }}
          >
            {!!message && <BodyMedium>{message}</BodyMedium>}
            {!captureTarget && offline && (
              <BodyMedium>Offline · Cached forms</BodyMedium>
            )}
            {!captureTarget && !form && (
              <>
                <Button onPress={refresh}>
                  Refresh forms and retry uploads
                </Button>
                {queued.map((p) => (
                  <BodyMedium key={p.submission.id}>
                    {p.name} · {p.error ?? "Pending upload"}
                  </BodyMedium>
                ))}
                <Picker
                  style="inset-picker"
                  options={(catalog?.forms ?? []).map((f) => ({
                    value: f.id,
                    label: f.name,
                  }))}
                  selected=""
                  onChange={(value) =>
                    open(catalog?.forms.find((f) => f.id === value))
                  }
                />
                {catalog && !catalog.forms.length && (
                  <BodyMedium>No open forms assigned to you.</BodyMedium>
                )}
              </>
            )}
            {form && !captureTarget && (
              <>
                <Heading1Small
                  color={colors.body.default}
                  style={{ textAlign: "center" }}
                >
                  {eventLabel}
                </Heading1Small>
                {!!form.description && (
                  <BodyMedium>{form.description}</BodyMedium>
                )}
                {manual ? (
                  <ManualTargetSelection
                    key={selectionVersion}
                    kind={form.target}
                    onChanged={setDetails}
                  />
                ) : (
                  <FormScheduleSelection
                    key={selectionVersion}
                    event={event}
                    scout={scout}
                    form={form}
                    catalogTeams={catalog?.teams ?? []}
                    onChanged={setDetails}
                  />
                )}
              </>
            )}
            {form && captureTarget && (
              <>
                <Heading1Small color={colors.body.default}>
                  {[
                    captureTarget.match?.split("_").at(-1)?.toUpperCase(),
                    captureTarget.team
                      ? "Team " + captureTarget.team
                      : undefined,
                    captureTarget.alliance
                      ? captureTarget.alliance === "red"
                        ? "Red alliance"
                        : "Blue alliance"
                      : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Heading1Small>
                {!!form.description && (
                  <BodyMedium>{form.description}</BodyMedium>
                )}
                {form.questions.map((q) => {
                  const value = answers[q.id];
                  const set = (next: Answers[string]) =>
                    setAnswers((previous) => ({ ...previous, [q.id]: next }));
                  const values = Array.isArray(value) ? value : [];
                  return (
                    <View key={q.id} style={{ gap: 8 }}>
                      <LabelSmall>
                        {q.title}
                        {q.required ? " *" : ""}
                      </LabelSmall>
                      {!!q.hint && <BodyMedium>{q.hint}</BodyMedium>}
                      {q.kind === "Short Answer Text" ? (
                        <TextField
                          multiline
                          value={typeof value === "string" ? value : ""}
                          onChangeText={(v) => set(v.slice(0, 10000))}
                        />
                      ) : q.kind === "Rating" ? (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                          }}
                        >
                          <Button
                            disabled={value === q.minimum}
                            onPress={() =>
                              set(
                                Math.max(
                                  q.minimum,
                                  typeof value === "number"
                                    ? value - 1
                                    : q.minimum,
                                ),
                              )
                            }
                          >
                            −
                          </Button>
                          <BodyMedium>
                            {value ?? "Not answered"} ({q.minimum}–{q.maximum})
                          </BodyMedium>
                          <Button
                            disabled={value === q.maximum}
                            onPress={() =>
                              set(
                                Math.min(
                                  q.maximum,
                                  typeof value === "number"
                                    ? value + 1
                                    : q.minimum,
                                ),
                              )
                            }
                          >
                            +
                          </Button>
                        </View>
                      ) : q.kind === "Photo" ? (
                        <PhotoAnswer
                          photos={values}
                          limit={q.maxPhotos}
                          change={set}
                        />
                      ) : (
                        <Picker
                          style="inset-picker"
                          multiSelect={q.kind === "Multiple Select"}
                          selected={
                            q.kind === "Multiple Select"
                              ? values
                              : typeof value === "string"
                                ? value
                                : ""
                          }
                          options={q.options.map((o) => ({
                            value: o.id,
                            label: o.label,
                            description: o.hint,
                            disabled:
                              q.kind === "Multiple Select" &&
                              !values.includes(o.id) &&
                              values.length >= q.maximum,
                          }))}
                          onChange={(v) =>
                            set(
                              q.kind === "Multiple Select"
                                ? values.includes(v)
                                  ? values.length === 1
                                    ? null
                                    : values.filter((x) => x !== v)
                                  : [...values, v]
                                : v,
                            )
                          }
                        />
                      )}
                      {!q.required && value != null && (
                        <Button filled={false} onPress={() => set(null)}>
                          Clear answer
                        </Button>
                      )}
                    </View>
                  );
                })}
              </>
            )}
          </ScrollView>
          {form && !captureTarget && (
            <View style={{ gap: 8 }}>
              {!!queued.length && (
                <Button density="compact" filled={false} onPress={refresh}>
                  Retry {queued.length} pending{" "}
                  {queued.length === 1 ? "response" : "responses"}
                </Button>
              )}
              <Button
                variant="primary"
                disabled={busy || !target}
                onPress={start}
              >
                Start form
              </Button>
              <Button
                variant="primary"
                filled={false}
                disabled={busy}
                onPress={() => {
                  setDetails(null);
                  setManual((v) => !v);
                  setSelectionVersion((v) => v + 1);
                }}
              >
                {manual ? "Use scouter schedule" : "Enter details manually"}
              </Button>
            </View>
          )}
          {form && captureTarget && (
            <Button
              variant="primary"
              disabled={busy || !complete(form, answers)}
              onPress={submit}
            >
              Submit response
            </Button>
          )}
        </View>
      </SafeAreaView>
    </>
  );
}
