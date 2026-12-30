import React, { useCallback, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { v4 as uuid } from "uuid";
import Button from "../../lib/components/Button";
import TextField from "../../lib/components/TextField";
import BodyMedium from "../../lib/components/text/BodyMedium";
import TitleMedium from "../../lib/components/text/TitleMedium";
import LabelSmall from "../../lib/components/text/LabelSmall";
import { Picker } from "../../lib/components/Picker";
import { NavBar } from "../../lib/components/NavBar";
import { IconButton } from "../../lib/components/IconButton";
import {
  useScouterStore,
  useTeamStore,
  useTournamentStore,
} from "../../lib/storage/userStores";
import { useMatchScheduleStore } from "../../lib/services";
import {
  complete,
  type Answers,
  type Catalog,
  type Form,
  type Pending,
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
  if (!owner || !code || !scout || !event)
    return (
      <BodyMedium>Choose a scouting team and tournament first.</BodyMedium>
    );
  return (
    <FormScreen
      key={JSON.stringify([owner, scout.uuid, event.key, origin, code])}
      event={event.key}
      scout={scout.uuid}
    />
  );
}

function FormScreen({ event, scout }: { event: string; scout: string }) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [offline, setOffline] = useState(false);
  const [message, setMessage] = useState("");
  const [queued, setQueued] = useState<Pending[]>([]);
  const [form, setForm] = useState<Form>();
  const [team, setTeam] = useState("");
  const [match, setMatch] = useState("");
  const [alliance, setAlliance] = useState<"red" | "blue" | "">("");
  const [answers, setAnswers] = useState<Answers>({});
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const schedule = useMatchScheduleStore((s) => s.data);
  const matches =
    schedule?.tournamentKey === event
      ? schedule.matches.filter((m) => m.matchType !== 2)
      : [];
  const matchKey = (m: (typeof matches)[number]) =>
    event + "_" + (m.matchType === 0 ? "qm" : "em") + m.matchNumber;
  const selectedMatch = matches.find((m) => matchKey(m) === match);
  const shiftFor = (m: (typeof matches)[number]) =>
    form?.shifts.find(
      (s) =>
        s.level === (m.matchType === 0 ? "qualification" : "elimination") &&
        s.start <= m.matchNumber &&
        s.end >= m.matchNumber,
    );
  const matchAssigned = (m: (typeof matches)[number]) =>
    Object.values(shiftFor(m)?.slots ?? {}).some((people) =>
      people.includes(scout),
    );
  const teamAssigned = (n: number) => {
    if (form?.target === "team")
      return form.assignments[String(n)]?.includes(scout);
    if (!selectedMatch) return false;
    const slot = selectedMatch.teams.find((t) => t.number === n);
    if (!slot?.alliance) return false;
    const station =
      selectedMatch.teams
        .filter((t) => t.alliance === slot.alliance)
        .findIndex((t) => t.number === n) + 1;
    return shiftFor(selectedMatch)?.slots[
      (slot.alliance === "red" ? "R" : "B") + station
    ]?.includes(scout);
  };
  const currentScope = scope();
  const refresh = async () => {
    if (!currentScope) return;
    setMessage("");
    setQueued(await pending(currentScope));
    try {
      const loaded = await loadCatalog(currentScope, event);
      setCatalog(loaded.catalog);
      setOffline(loaded.offline);
    } catch {
      setCatalog(undefined);
      setMessage("Forms unavailable. Connect to download your team's forms.");
    }
    setQueued(await flush(currentScope));
  };
  useFocusEffect(
    useCallback(() => {
      void refresh().catch((e) => setMessage(e.message));
    }, [event, scout]),
  );
  const open = (selected: Form) => {
    setForm(selected);
    setAnswers({});
    setMatch("");
    setTeam("");
    setAlliance("");
    setId(uuid());
    setMessage("");
    setSearch("");
  };
  const teamOptions = [
    ...new Set([
      ...(catalog?.teams ?? []),
      ...matches.flatMap((m) => m.teams.map((t) => t.number)),
    ]),
  ].sort((a, b) => a - b);
  const selectableTeams =
    form?.target === "team"
      ? teamOptions
      : (selectedMatch?.teams.map((t) => t.number) ?? []);
  const targetReady =
    form?.target === "team"
      ? selectableTeams.includes(Number(team))
      : !!selectedMatch &&
        (form?.target === "match"
          ? selectableTeams.includes(Number(team))
          : !!alliance);
  const submit = async () => {
    if (
      !currentScope ||
      !form ||
      busy ||
      !targetReady ||
      !complete(form, answers)
    )
      return;
    if (JSON.stringify(answers).length > 400000)
      throw new Error("Response is too large. Remove some photos.");
    setBusy(true);
    try {
      await enqueue(currentScope, {
        formId: form.id,
        name: form.name,
        submission: {
          id,
          revision: form.revision,
          tournamentKey: event,
          team: form.target === "alliance" ? null : Number(team),
          match: form.target === "team" ? null : match,
          alliance: form.target === "alliance" && alliance ? alliance : null,
          answers,
        },
      });
      setQueued(await pending(currentScope));
      setForm(undefined);
      setSearch("");
      setMessage("Response saved on this device.");
      const rest = await flush(currentScope);
      setQueued(rest);
      setMessage(
        rest.some((item) => item.submission.id === id)
          ? "Response saved on this device. Retry pending uploads when connected."
          : "Response submitted.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <NavBar
        title={form?.name ?? "Forms"}
        left={
          <IconButton
            icon="arrow_back_ios"
            label="Back"
            onPress={() => {
              if (busy) return;
              if (!form) router.back();
              else
                Alert.alert(
                  "Discard response?",
                  "Unsaved answers will be lost.",
                  [
                    { text: "Keep editing", style: "cancel" },
                    {
                      text: "Discard",
                      style: "destructive",
                      onPress: () => setForm(undefined),
                    },
                  ],
                );
            }}
          />
        }
      />
      <SafeAreaView edges={["left", "right", "bottom"]} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 24, gap: 16 }}
        >
          {!!message && <BodyMedium>{message}</BodyMedium>}
          {!form ? (
            <>
              {offline && <BodyMedium>Offline · Cached forms</BodyMedium>}
              <Button onPress={refresh}>Refresh forms and retry uploads</Button>
              {!!queued.length && (
                <BodyMedium>
                  {queued.length} pending{" "}
                  {queued.length === 1 ? "response" : "responses"}
                </BodyMedium>
              )}
              {queued.map((p) => (
                <BodyMedium key={p.submission.id}>
                  {p.name} · {p.error ?? "Pending upload"}
                </BodyMedium>
              ))}
              {catalog?.forms.map((f) => (
                <Button key={f.id} onPress={() => open(f)}>
                  {f.name} ·{" "}
                  {f.target === "team"
                    ? "Team"
                    : f.target === "match"
                      ? "Team-match"
                      : "Alliance-match"}
                </Button>
              ))}
              {catalog && !catalog.forms.length && (
                <BodyMedium>No open forms assigned to you.</BodyMedium>
              )}
            </>
          ) : (
            <>
              {!!form.description && (
                <BodyMedium>{form.description}</BodyMedium>
              )}
              <TitleMedium>
                {form.target === "team" ? "Select a team" : "Select a match"}
              </TitleMedium>
              {form.target !== "team" && (
                <>
                  {match ? (
                    <Button
                      filled={false}
                      onPress={() => {
                        setMatch("");
                        setTeam("");
                        setAlliance("");
                      }}
                    >
                      Change match
                    </Button>
                  ) : (
                    <TextField
                      placeholder="Search matches"
                      value={search}
                      onChangeText={setSearch}
                    />
                  )}
                  <Picker
                    style="inset-picker"
                    selected={match}
                    onChange={(v) => {
                      setMatch(v);
                      setTeam("");
                      setAlliance("");
                      setSearch("");
                    }}
                    options={matches
                      .filter((m) =>
                        match
                          ? matchKey(m) === match
                          : String(m.matchNumber).includes(search),
                      )
                      .map((m) => ({
                        value: matchKey(m),
                        label:
                          (m.matchType === 0
                            ? "Qualification "
                            : "Elimination ") + m.matchNumber,
                        description: matchAssigned(m)
                          ? "Assigned to you"
                          : undefined,
                      }))}
                  />
                  {!matches.length && (
                    <BodyMedium>
                      Download this tournament&apos;s match schedule while
                      connected.
                    </BodyMedium>
                  )}
                </>
              )}
              {form.target !== "alliance" && (
                <>
                  {form.target === "team" &&
                    (team ? (
                      <Button
                        filled={false}
                        onPress={() => {
                          setTeam("");
                          setSearch("");
                        }}
                      >
                        Change team
                      </Button>
                    ) : (
                      <TextField
                        placeholder="Search team number"
                        value={search}
                        onChangeText={setSearch}
                        keyboardType="number-pad"
                      />
                    ))}
                  <Picker
                    style="inset-picker"
                    selected={team}
                    onChange={setTeam}
                    options={selectableTeams
                      .filter(
                        (n) =>
                          form.target !== "team" ||
                          (team
                            ? String(n) === team
                            : String(n).includes(search)),
                      )
                      .map((n) => ({
                        value: String(n),
                        label: String(n),
                        description: teamAssigned(n)
                          ? "Assigned to you"
                          : undefined,
                      }))}
                  />
                </>
              )}
              {form.target === "alliance" && selectedMatch && (
                <Picker
                  style="inset-picker"
                  selected={alliance}
                  onChange={(v) => setAlliance(v as "red" | "blue")}
                  options={["red", "blue"].map((v) => ({
                    value: v,
                    label: v === "red" ? "Red alliance" : "Blue alliance",
                    description: shiftFor(selectedMatch)?.slots[v]?.includes(
                      scout,
                    )
                      ? "Assigned to you"
                      : undefined,
                  }))}
                />
              )}
              <TitleMedium>Questions</TitleMedium>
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
              <Button
                variant="primary"
                disabled={busy || !targetReady || !complete(form, answers)}
                onPress={submit}
              >
                Submit response
              </Button>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </>
  );
}
