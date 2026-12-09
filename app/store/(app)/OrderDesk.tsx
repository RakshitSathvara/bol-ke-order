"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckIcon, MicIcon, SpeakerIcon, StopIcon } from "@/components/icons";
import { Button, Card, Skeleton } from "@/components/ui";
import { Waveform, type Playback } from "@/components/Waveform";
import type { Distributor, DraftLine, OrderView, SavedLine } from "@/domain/schema";
import {
  isConfirmPhrase,
  isDonePhrase,
  isReadAllPhrase,
  isSendPhrase,
  isUndoPhrase,
  moveCommandOf,
  sendTargetOf,
  sentencesOf,
  type MoveCommand,
} from "@/domain/speech";
import { send, useResource } from "@/lib/client/api";
import { useOnLinksChanged } from "@/lib/client/linkWatch";
import { rupees, spellGrams } from "@/lib/client/format";
import { isOffline, useOffline } from "@/lib/client/online";
import {
  askQuestion,
  fetchSummary,
  resolveByTap,
  resolveByVoice,
  saveOrderLines,
} from "@/lib/client/orderApi";
import { parseUtterance } from "@/lib/client/parseUtterance";
import { sendUtterance } from "@/lib/client/sendUtterance";
import { SpeechPlayer } from "@/lib/client/speech";
import { STATUS_SPEECH } from "@/lib/client/statusWatch";
import { playTicks, prepareTicks } from "@/lib/client/tick";
import { UtteranceRecorder, type RecorderError } from "@/lib/client/utteranceRecorder";
import { useT } from "@/lib/i18n";
import { toLatin } from "@/lib/i18n/latin";
import { applyParsed } from "@/lib/orders/compute";
import { questionKind } from "@/lib/orders/price";
import { unavailableSpeech } from "@/lib/orders/route";
import { linesSpeech, removalSpeech, sentSpeech, spokenName } from "@/lib/orders/summary";
import type { ShopInfo } from "@/lib/shop/types";
import { LineRow, QuestionCard, lineName, type DistributorTag } from "./desk/LineRow";
import {
  HomeStage,
  ReviewStage,
  SentStage,
  ServiceWarning,
  SignInAgain,
  WaitingStage,
  type MissingKeys,
  type SentOrder,
} from "./desk/stages";
import { NOTICE, PARSE_NOTICE, RECORDER_NOTICE, SPEECH_NOTICE, STATUS, counted } from "./desk/text";

type Banner = { tone: "info" | "done" | "warn"; text: string };
type Stage = "home" | "listening" | "review" | "sent";
/** What the last utterance did, shown under the transcript. */
type Action = { id: number; ok: boolean; text: string };

/** What is sent back when saving: a saved line without its computed fields. */
function toDraft(line: SavedLine): DraftLine {
  return {
    raw_phrase: line.raw_phrase,
    brand: line.brand,
    item: line.item,
    variant: line.variant,
    pack_size: line.pack_size,
    quantity: line.quantity,
    unit: line.unit,
    catalogue_item_id: line.catalogue_item_id,
    confidence: line.confidence,
    clarification: line.clarification,
    resolved_by: line.resolved_by,
    distributor_id: line.distributor_id,
  };
}

/**
 * The store's home (Plan 03, step 6): one page in four states.
 * - home: one large mic;
 * - listening: what was heard, and each line as it arrives, tagged with its distributor;
 * - review: after "बस", the order grouped by distributor, ready to send;
 * - sent: where each order went.
 * A question can come up while listening: it is spoken, shown large at the
 * top with up to three buttons, and the mic listens again once it is asked.
 */
export function OrderDesk() {
  const t = useT();
  const [order, setOrder] = useState<OrderView | null>(null);
  // Which keys this server has. Without them voice is off, and the page says
  // so up front (the Docker setup runs with no keys at all). Also whether any
  // distributor has said yes yet (Plan 04, step 7).
  const shopInfo = useResource<ShopInfo>("/api/store/shop");
  const services = shopInfo.data?.services;
  useOnLinksChanged(shopInfo.reload);
  // A distributor said yes, but this server shows its items only after its 30 seconds: look again.
  const arriving = (shopInfo.data?.distributors.length ?? 1) === 0 && (shopInfo.data?.arriving.length ?? 0) > 0;
  useEffect(() => {
    if (!arriving) return;
    const timer = setInterval(shopInfo.reload, 10_000);
    return () => clearInterval(timer);
  }, [arriving, shopInfo.reload]);
  const speechOff = services?.speech === false;
  const parsingOff = services?.parsing === false;
  const offline = useOffline();
  const [loadFailed, setLoadFailed] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [working, setWorking] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  // True from the readback until he adds more: the review state.
  const [reviewing, setReviewing] = useState(false);
  // What the last send placed, for the sent state.
  const [sent, setSent] = useState<{ orders: SentOrder[]; left: number } | null>(null);
  // The sentence being spoken, for the playback waveform.
  const [playback, setPlayback] = useState<Playback | null>(null);

  const recorderRef = useRef<UtteranceRecorder | null>(null);
  const ringRef = useRef<HTMLSpanElement | null>(null);
  // The order as last saved, for work that runs after an await.
  const orderRef = useRef<OrderView | null>(null);
  // Utterances and taps are applied one at a time, in the order they happened.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const speechRef = useRef<SpeechPlayer | null>(null);
  // The question last spoken aloud, so the same one is not repeated.
  const spokenRef = useRef<string | null>(null);
  // True right after the readback: only then does "भेज दो" send.
  const awaitingConfirmRef = useRef(false);
  const actionIdRef = useRef(1);
  // The draft before each change, for "वापस". Cleared once anything is sent.
  const historyRef = useRef<DraftLine[][]>([]);

  function remember(current: OrderView) {
    historyRef.current = [...historyRef.current, current.lines.map(toDraft)].slice(-20);
  }

  function log(ok: boolean, text: string) {
    setAction({ id: actionIdRef.current++, ok, text });
  }

  /**
   * Speaks without waiting; the mic pauses for exactly as long as audio plays.
   * A list is spoken one part after another. A single reply is split into its
   * sentences, so the voice starts with the first while the rest are made.
   */
  const say = useCallback((text: string | string[]) => {
    speechRef.current ??= new SpeechPlayer({
      onStart: (playing) => {
        recorderRef.current?.mute();
        setPlayback(playing);
        setSpeaking(true);
      },
      onEnd: () => {
        recorderRef.current?.unmute();
        setSpeaking(false);
        setPlayback(null);
      },
    });
    void speechRef.current.say(Array.isArray(text) ? text : sentencesOf(text));
  }, []);

  // A distributor's reply, from the store frame's watch. Said here because this
  // page pauses the mic while it speaks; while he is speaking, the banner alone tells him.
  useEffect(() => {
    const onStatus = (event: Event) => {
      event.preventDefault();
      if (!recorderRef.current) say((event as CustomEvent<string[]>).detail);
    };
    window.addEventListener(STATUS_SPEECH, onStatus);
    return () => window.removeEventListener(STATUS_SPEECH, onStatus);
  }, [say]);

  /**
   * Shows the saved order, and asks its first open question aloud, once,
   * after `lead` when there is one. Returns true if it asked a new question.
   */
  function show(next: OrderView, lead: string[] = []): boolean {
    orderRef.current = next;
    setOrder(next);

    // Ask the first open question aloud, once. It is always on screen as well.
    const question = next.lines.find((line) => line.clarification)?.clarification;
    if (!question) spokenRef.current = null;
    else if (question.question_hi !== spokenRef.current) {
      spokenRef.current = question.question_hi;
      say(lead.length > 0 ? [...lead, question.question_hi] : question.question_hi);
      return true;
    }
    return false;
  }

  /** The notice for a failed call, or "No internet connection" when that is why it failed. */
  function failure(whenFailed: string): string {
    return isOffline() ? NOTICE.offline : whenFailed;
  }

  /** Shows the failure notice when a call fails; returns the value only on success. */
  function unwrap<T>(result: T | "unauthorized" | null, whenFailed: string): T | null {
    if (result === "unauthorized") {
      setNotice(NOTICE.signInAgain);
      return null;
    }
    if (result === null) {
      setNotice(failure(whenFailed));
      return null;
    }
    return result;
  }

  /**
   * Items left off because no distributor can supply them now: shown in the
   * screen's language, and returned to be said before anything else.
   */
  function leftOff(names: string[]): string[] {
    if (names.length === 0) return [];
    const text = t(counted(names.length, "notAvailable"), {
      name: names.map((name) => spellGrams(toLatin(name))).join(", "),
    });
    setNotice(text);
    setBanner({ tone: "warn", text });
    return [unavailableSpeech(names)];
  }

  function enqueue(task: () => Promise<void>) {
    setWorking((count) => count + 1);
    queueRef.current = queueRef.current
      .then(task)
      .catch(() => setNotice(failure(NOTICE.failed)))
      .finally(() => setWorking((count) => count - 1));
  }

  useEffect(() => {
    let cancelled = false;
    void send<{ order: OrderView }>("POST", "/api/store/orders").then((result) => {
      if (cancelled) return;
      if (result.ok) {
        orderRef.current = result.data.order;
        setOrder(result.data.order);
      } else {
        if (result.status === 401) setNotice(NOTICE.signInAgain);
        setLoadFailed(true);
      }
    });
    return () => {
      cancelled = true;
      speechRef.current?.stop();
      recorderRef.current?.stop();
      recorderRef.current = null;
    };
  }, []);

  /** "बस": the summary, distributor by distributor, and the review state. */
  async function readBack() {
    const current = orderRef.current;
    if (!current) return;
    const result = await fetchSummary(current.id);
    if (result.ok) {
      awaitingConfirmRef.current = true;
      setSent(null);
      setReviewing(true);
      setBanner({ tone: "info", text: result.summary_hi });
      say(result.speech_text);
      return;
    }
    if (result.reason === "empty") setNotice(NOTICE.empty);
    else if (result.reason === "open_questions") {
      setNotice(NOTICE.answerFirst);
      const open = current.lines.find((line) => line.clarification)?.clarification;
      if (open) say(open.question_hi);
    } else setNotice(failure(NOTICE.noSummary));
  }

  /** "पूरा सुनाओ": every line aloud, then the summary and "भेज दूं?". */
  async function readAll() {
    const current = orderRef.current;
    if (!current) return;
    if (current.lines.length === 0) {
      setNotice(NOTICE.empty);
      return;
    }
    const lines = linesSpeech(current.lines);
    const result = await fetchSummary(current.id);
    log(true, t(counted(current.lines.length, "readOut"), { n: current.lines.length }));
    if (result.ok) {
      awaitingConfirmRef.current = true;
      setSent(null);
      setReviewing(true);
      setBanner({ tone: "info", text: result.summary_hi });
      say([...lines, result.speech_text]);
      return;
    }
    // A question is still open, or the summary failed: read the lines, then ask again.
    const open = current.lines.find((line) => line.clarification)?.clarification;
    say(open ? [...lines, open.question_hi] : lines);
  }

  function stopListening(stopSpeech = true) {
    if (stopSpeech) speechRef.current?.stop();
    recorderRef.current?.stop();
    recorderRef.current = null;
    setListening(false);
  }

  async function startListening() {
    if (recorderRef.current) return;
    if (speechOff) {
      setNotice(NOTICE.speechOff);
      return;
    }
    // Every clip goes to the server: with no connection, nothing would be heard.
    if (isOffline()) {
      setNotice(NOTICE.offline);
      return;
    }
    // Sound needs a tap to start; this is one.
    prepareTicks();
    const recorder = new UtteranceRecorder({
      onUtterance: handleUtterance,
      onLevel: (level) => {
        // Written straight to the DOM: 20 updates a second should not re-render.
        ringRef.current?.style.setProperty("--level", level.toFixed(2));
      },
    });
    try {
      await recorder.start();
    } catch (error) {
      setNotice(RECORDER_NOTICE[error as RecorderError] ?? NOTICE.noMicSupport);
      return;
    }
    recorderRef.current = recorder;
    setNotice(null);
    // Nothing is said as the mic opens: he can start speaking at once.
    setListening(true);
  }

  /**
   * Places the draft with its distributors, one order each, or with one only
   * ("सिर्फ Sharma को भेज दो"). Whatever is not sent stays on the draft.
   */
  async function sendOrder(onlyDistributorId: string | null = null) {
    const current = orderRef.current;
    if (!current) return;
    if (current.lines.length === 0) {
      setNotice(NOTICE.empty);
      say("अभी order खाली है।");
      return;
    }
    const only = onlyDistributorId ? current.distributors.find((one) => one.id === onlyDistributorId) : null;
    if (only && !current.lines.some((line) => line.distributor_id === only.id)) {
      setNotice(t("Nothing on the order is for {name}.", { name: only.name }));
      say(`${only.name} के लिए कोई item नहीं है।`);
      return;
    }
    const result = await send<{ sent: OrderView[]; draft: OrderView }>(
      "POST",
      `/api/store/orders/${current.id}/send`,
      onlyDistributorId ? { distributor_id: onlyDistributorId } : {},
    );
    if (!result.ok) {
      if (result.error === "not_ready") {
        // A question is still open: ask it, so he can answer and send again.
        setNotice(NOTICE.answerFirst);
        const open = current.lines.find((line) => line.clarification)?.clarification;
        if (open) say(open.question_hi);
        else say("पहले सवाल का जवाब दीजिये।");
      } else setNotice(failure(NOTICE.notSent));
      return;
    }
    const { sent: placed, draft } = result.data;
    // What went out cannot be taken back with "वापस".
    historyRef.current = [];
    const nameOf = (id: string | null) =>
      current.distributors.find((distributor) => distributor.id === id)?.name ?? "Distributor";
    show(draft);
    setBanner(null);
    setReviewing(false);
    setSent({
      orders: placed.map((placedOrder) => ({
        distributor: nameOf(placedOrder.distributor_id),
        items: placedOrder.lines.length,
        total: placedOrder.estimated_total,
      })),
      left: draft.lines.length,
    });
    // What went to whom, said aloud: he hears the order back as it goes.
    say(
      sentSpeech(
        placed.map((placedOrder) => ({
          name: nameOf(placedOrder.distributor_id),
          items: placedOrder.lines.length,
          total: placedOrder.estimated_total,
        })),
      ),
    );
    // Nothing left to order: the mic closes, so the next words do not start an order by accident.
    if (draft.lines.length === 0) stopListening(false);
  }

  async function processUtterance(audio: Blob, durationMs: number) {
    const current = orderRef.current;
    if (!current) return;
    const stt = await sendUtterance(audio, current.id, durationMs);
    if (!stt.ok) {
      setNotice(failure(SPEECH_NOTICE[stt.reason]));
      // A missing, refused or spent key fails every clip the same way, so the mic closes.
      if (stt.reason === "not_configured" || stt.reason === "key_rejected" || stt.reason === "no_credit") {
        stopListening(false);
      }
      return;
    }
    const said = stt.data.transcript;
    setHeard(said);
    setBanner(null); // an earlier answer no longer applies to these words

    // "भेज दो", "send it", "order कर दो": the order goes now, and the app says
    // what went to whom. "सिर्फ Sharma को भेज दो" sends one distributor's, and
    // "हाँ" right after "भेज दूं?" sends too. Matched in code: the model never
    // decides to send.
    const distributors = current.distributors;
    const wasAwaiting = awaitingConfirmRef.current;
    awaitingConfirmRef.current = false;
    const sendTo = sendTargetOf(said, distributors);
    if (sendTo || isSendPhrase(said) || (wasAwaiting && isConfirmPhrase(said))) {
      await sendOrder(sendTo?.id ?? null);
      return;
    }

    // "Maggi Gupta से मंगाओ": the line goes to another distributor.
    const move = moveCommandOf(said, distributors);
    if (move) {
      await moveLine(move);
      return;
    }

    // "वापस": the order as it was before the last change.
    if (isUndoPhrase(said)) {
      await undo();
      return;
    }

    // "पूरा सुनाओ": he wants to hear every line. Checked before "बस", so
    // "बस, पूरा सुनाओ" reads everything and not only the summary.
    if (isReadAllPhrase(said)) {
      await readAll();
      return;
    }

    // "बस", "हो गया": he has finished, so read the order back and ask "भेज दूं?".
    if (isDonePhrase(said)) {
      await readBack();
      return;
    }

    // "1 carton के कितने रुपये हैं?", "1 carton में कितने आते हैं?": answer it,
    // and leave the order as it is.
    if (questionKind(said)) {
      const answer = await askQuestion(current.id, stt.data.utterance_id);
      if (answer.ok) {
        setBanner({ tone: "info", text: answer.answer_hi });
        say(answer.speech_text);
      } else if (answer.reason === "unknown_product") {
        setNotice(NOTICE.whichProduct);
        say("किस item के बारे में? नाम बताइये।");
      } else setNotice(failure(NOTICE.noAnswer));
      return;
    }

    // If a question is open, these words may be its answer.
    const openIndex = current.lines.findIndex((line) => line.clarification);
    if (openIndex !== -1) {
      remember(current);
      const answer = unwrap(
        await resolveByVoice(current.id, openIndex, stt.data.utterance_id),
        NOTICE.answerNotSaved,
      );
      if (!answer?.resolved) historyRef.current.pop();
      if (answer?.resolved) {
        setSent(null);
        // A product no distributor has now is taken off, and that is said before anything else.
        const lead = leftOff(answer.unavailable ?? []);
        const askedAloud = show(answer.order, lead);
        const asked = current.lines[openIndex];
        if (lead.length > 0) {
          if (!askedAloud) say(lead);
        } else if (answer.order.lines.length < current.lines.length) {
          // "हटा दो": the line he was asked about is off the order.
          log(true, t("Removed: {name}", { name: lineName(asked) }));
          if (!askedAloud) say(removalSpeech([spokenName(asked)]));
        } else log(true, t("Answered: {name}", { name: lineName(answer.order.lines[openIndex]) }));
        return;
      }
      // Not an answer: carry on and treat it as more of the order.
    }

    const parsed = await parseUtterance(current.id, stt.data.utterance_id);
    if (!parsed.ok) {
      setNotice(failure(PARSE_NOTICE[parsed.reason]));
      return;
    }
    // Items none of the shop's distributors can supply now, left off by the server.
    const unavailable = parsed.data.unavailable ?? [];
    // "Maggi हटा दो": the lines he asked to take off, as they are on the order now.
    const removed = (parsed.data.removes_line_indexes ?? [])
      .map((index) => current.lines[index])
      .filter((line): line is SavedLine => line !== undefined);
    if (parsed.data.lines.length === 0 && removed.length === 0) {
      const open = openIndex !== -1 ? current.lines[openIndex].clarification : null;
      if (unavailable.length > 0) {
        // Nothing he said can be ordered now: say so, then any open question again.
        say([...leftOff(unavailable), ...(open ? [open.question_hi] : [])]);
      } else if (open) {
        // He was answering, but the answer did not fit: ask again, so he hears what is wanted.
        setNotice(NOTICE.answerNotEnough);
        say(open.question_hi);
      } else setNotice(NOTICE.notAnOrder); // neither an order line nor an answer
      return;
    }

    const lines = applyParsed(current.lines.map(toDraft), parsed.data);
    remember(current);
    const saved = unwrap(await saveOrderLines(current.id, lines), NOTICE.orderNotSaved);
    if (!saved) {
      historyRef.current.pop();
      return;
    }
    setSent(null);
    // Items left off as not available are said first, and a new question after them.
    const lead = leftOff(unavailable);
    const askedAloud = show(saved.order, lead);
    // With no new question, what changed is said after them, so it works hands-free.
    const told = [...lead];
    // New lines take him back from the review to the list; a tick for each.
    const added = parsed.data.lines.filter((line) => line.replaces_line_index === null).length;
    if (added > 0) {
      setReviewing(false);
      playTicks(added);
    }

    if (removed.length > 0) {
      log(
        true,
        removed.length === 1
          ? t("Removed: {name}", { name: lineName(removed[0]) })
          : t("{n} items removed", { n: removed.length }),
      );
      told.push(removalSpeech(removed.map(spokenName)));
    }
    if (parsed.data.lines.length > 0) {
      const asked = parsed.data.clarifications.length;
      const only = parsed.data.lines.length === 1 ? parsed.data.lines[0] : null;
      log(
        true,
        asked > 0
          ? t(counted(asked, "asked"), { n: asked })
          : only && only.replaces_line_index !== null
            ? // He corrected or re-said a line that was already there.
              t("Corrected: {name}", { name: toLatin(spokenName({ ...only, label: null })) })
            : t(counted(added, "added"), { n: added }),
      );
      // A corrected line is said back, so the change is heard.
      const changed = only && only.replaces_line_index !== null ? saved.order.lines[only.replaces_line_index] : null;
      if (changed) told.push(...linesSpeech([changed]));
    }
    if (!askedAloud && told.length > 0) say(told);
  }

  /** "Maggi Gupta से मंगाओ": the line goes on that distributor's order, if it stocks it. */
  async function moveLine(move: MoveCommand<Distributor>) {
    const current = orderRef.current;
    if (!current) return;
    const words = move.productWords;
    const all = current.lines.map((line, index) => ({ line, index }));
    // With no product named: the line asking "किससे मंगाएं?", else the last one.
    const asking = all.filter(({ line }) => line.clarification?.kind === "distributor");
    const found =
      words.length === 0
        ? (asking.length > 0 ? asking : all).slice(-1)
        : all.filter(({ line }) => {
            // As written in the catalogue, and as he said it ("मैगी").
            const name = `${line.label ?? ""} ${line.brand ?? ""} ${line.item} ${line.raw_phrase}`.toLowerCase();
            return words.every((word) => name.includes(word));
          });
    if (found.length !== 1) {
      setNotice(NOTICE.whichItem);
      say("कौन सा item? नाम के साथ बोलिये।");
      return;
    }
    const { line, index } = found[0];
    const name = spokenName(line);
    const distributor = move.distributor.name;
    if (line.distributor_id === move.distributor.id) {
      say(`${name} पहले से ${distributor} से है।`);
      log(true, t("{name} is already from {distributor}", { name: lineName(line), distributor }));
      return;
    }
    remember(current);
    const lines = current.lines.map(toDraft).map((draft, i) =>
      i !== index
        ? draft
        : {
            ...draft,
            distributor_id: move.distributor.id,
            // Naming the distributor answers "किससे मंगाएं?".
            ...(draft.clarification?.kind === "distributor"
              ? { clarification: null, resolved_by: "voice" as const }
              : {}),
          },
    );
    const saved = unwrap(await saveOrderLines(current.id, lines), NOTICE.orderNotSaved);
    if (!saved) {
      historyRef.current.pop();
      return;
    }
    setSent(null);
    show(saved.order);
    if (saved.order.lines[index]?.distributor_id === move.distributor.id) {
      say(`${name} अब ${distributor} से।`);
      log(true, t("{name} now from {distributor}", { name: lineName(line), distributor }));
    } else {
      // That distributor does not stock it, so the line stayed where it was.
      historyRef.current.pop();
      setNotice(t("{distributor} does not stock {name}", { name: lineName(line), distributor }));
      say(`${distributor} के पास ${name} नहीं है।`);
    }
  }

  /** "वापस": the order as it was before the last change. */
  async function undo() {
    const current = orderRef.current;
    if (!current) return;
    const previous = historyRef.current.pop();
    if (!previous) {
      setNotice(NOTICE.nothingToUndo);
      say("वापस करने को कुछ नहीं है।");
      return;
    }
    const saved = unwrap(await saveOrderLines(current.id, previous), NOTICE.orderNotSaved);
    if (!saved) return;
    show(saved.order);
    say("पिछला बदलाव हटा दिया।");
    log(true, t("Last change undone"));
  }

  // Back online: a notice that there was no connection no longer holds.
  useEffect(() => {
    const onOnline = () => setNotice((current) => (current === NOTICE.offline ? null : current));
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  // The recorder keeps the handler it was started with. Each clip goes to the
  // latest one instead, so what it shows is in the language chosen now.
  const processRef = useRef(processUtterance);
  useEffect(() => {
    processRef.current = processUtterance;
  });

  function handleUtterance(audio: Blob, durationMs: number) {
    setNotice(null);
    enqueue(() => processRef.current(audio, durationMs));
  }

  function chooseOption(lineIndex: number, optionIndex: number) {
    setNotice(null);
    enqueue(async () => {
      const current = orderRef.current;
      if (!current) return;
      remember(current);
      const answer = unwrap(await resolveByTap(current.id, lineIndex, optionIndex), NOTICE.answerNotSaved);
      if (!answer?.resolved) historyRef.current.pop();
      if (!answer) return;
      const lead = leftOff(answer.unavailable ?? []);
      const askedAloud = show(answer.order, lead);
      if (!answer.resolved) setNotice(NOTICE.answerNotEnough);
      else if (!askedAloud && lead.length > 0) say(lead);
      else if (!askedAloud && answer.order.lines.length < current.lines.length) {
        say(removalSpeech([spokenName(current.lines[lineIndex])]));
      }
    });
  }

  function replaceLines(change: (lines: DraftLine[]) => DraftLine[]) {
    setNotice(null);
    setBanner(null);
    awaitingConfirmRef.current = false;
    enqueue(async () => {
      const current = orderRef.current;
      if (!current) return;
      remember(current);
      const saved = unwrap(await saveOrderLines(current.id, change(current.lines.map(toDraft))), NOTICE.orderNotSaved);
      if (saved) show(saved.order);
      else historyRef.current.pop();
    });
  }

  /** A quantity set by hand also answers a "how many?" question on that line. */
  function setQuantity(lineIndex: number, quantity: number) {
    replaceLines((lines) =>
      lines.map((line, index) =>
        index === lineIndex
          ? {
              ...line,
              quantity,
              clarification: line.clarification && line.quantity === null ? null : line.clarification,
              resolved_by: "tap",
              confidence: 1,
            }
          : line,
      ),
    );
  }

  function toggle() {
    if (recorderRef.current) stopListening();
    else void startListening();
  }

  /** After a send with nothing left: back to the mic, listening at once. */
  function startNew() {
    setSent(null);
    setBanner(null);
    setAction(null);
    setHeard(null);
    void startListening();
  }

  const lines = order?.lines ?? [];
  const busy = working > 0;
  const openIndex = lines.findIndex((line) => line.clarification);
  const openQuestions = lines.filter((line) => line.clarification).length;
  // Every line needs a distributor, and no question may be open, before anything is sent.
  const ready = lines.length > 0 && openIndex === -1 && lines.every((line) => line.distributor_id);
  const stage: Stage = sent
    ? "sent"
    : reviewing && ready
      ? "review"
      : listening || lines.length > 0
        ? "listening"
        : "home";
  const warning: MissingKeys | null = speechOff || parsingOff ? { speechOff, parsingOff } : null;
  const tagFor = (line: SavedLine): DistributorTag | null => {
    const slot = order ? order.distributors.findIndex((distributor) => distributor.id === line.distributor_id) : -1;
    return order && slot !== -1 ? { name: order.distributors[slot].name, slot } : null;
  };
  const distributorCount = new Set(lines.map((line) => line.distributor_id)).size;

  // With no connection, nothing else can work, so that is what the line under the mic says.
  const shownNotice = offline ? NOTICE.offline : notice;
  const status = shownNotice
    ? { text: shownNotice, className: "text-danger" }
    : speaking
      ? { text: STATUS.speaking, className: "text-info" }
      : busy
        ? { text: STATUS.understanding, className: "text-ink-2" }
        : listening
          ? { text: STATUS.listening, className: "text-brand" }
          : { text: STATUS.idle, className: "text-ink-2" };

  if (loadFailed) {
    return (
      <p className="py-16 text-center text-[17px] font-medium text-danger">
        {notice === NOTICE.signInAgain
          ? t(NOTICE.signInAgain)
          : t("The order did not open. Check the network and reload the page.")}
        <SignInAgain notice={notice} />
      </p>
    );
  }
  if (shopInfo.data && shopInfo.data.distributors.length === 0) {
    return <WaitingStage info={shopInfo.data} />;
  }
  if (!order) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 py-6">
        <Skeleton className="h-40" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }
  if (stage === "home") {
    return <HomeStage onStart={() => void startListening()} disabled={speechOff} notice={shownNotice} warning={warning} />;
  }

  return (
    <div className="mx-auto max-w-2xl">
      {stage === "sent" && sent ? (
        <SentStage
          orders={sent.orders}
          left={sent.left}
          onNew={startNew}
          onOpenLeft={() => {
            setSent(null);
            setReviewing(true);
          }}
        />
      ) : stage === "review" ? (
        <ReviewStage
          order={order}
          summary={banner?.tone === "info" ? banner.text : null}
          busy={busy}
          onQuantity={setQuantity}
          onRemove={(lineIndex) => replaceLines((all) => all.filter((_, i) => i !== lineIndex))}
          onSendOne={(distributorId) => {
            setNotice(null);
            enqueue(() => sendOrder(distributorId));
          }}
          onAddMore={() => {
            setReviewing(false);
            setBanner(null);
            awaitingConfirmRef.current = false;
          }}
        />
      ) : (
        <div className="space-y-4">
          {warning && <ServiceWarning {...warning} />}
          {openIndex !== -1 && (
            <QuestionCard
              key={`${openIndex}-${lines[openIndex].clarification?.question_hi}`}
              line={lines[openIndex]}
              busy={busy}
              onOption={(optionIndex) => chooseOption(openIndex, optionIndex)}
              onQuantity={(quantity) => setQuantity(openIndex, quantity)}
            />
          )}
          {banner && (
            <p
              role="status"
              className={`rounded-2xl px-4 py-3 text-[17px] font-semibold ${
                banner.tone === "warn" ? "bg-warn-soft text-warn" : "bg-info-soft text-info"
              }`}
            >
              {toLatin(banner.text)}
            </p>
          )}
          <Card as="section" className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div className="min-w-0">
                <h1 className="text-lg font-bold">{t("Today's order")}</h1>
                <p className="text-sm text-ink-2">
                  {openQuestions > 0
                    ? t(counted(openQuestions, "open"), { n: openQuestions })
                    : t(counted(lines.length, "itemsValue"), { n: lines.length, amount: rupees(order.estimated_total) })}
                </p>
              </div>
              {lines.length > 0 && (
                <Button variant="danger" size="sm" className="shrink-0" disabled={busy} onClick={() => replaceLines(() => [])}>
                  {t("Clear all")}
                </Button>
              )}
            </div>
            {lines.length === 0 ? (
              <p className="px-4 py-10 text-center text-[17px] text-ink-2">
                {t("Speak: each item appears here as you say it.")}
              </p>
            ) : (
              <ol aria-live="polite">
                {lines.map((line, index) => (
                  <LineRow
                    key={`${index}-${line.raw_phrase}-${line.catalogue_item_id}`}
                    line={line}
                    index={index}
                    distributor={tagFor(line)}
                    asking={index === openIndex}
                    busy={busy}
                    onQuantity={(quantity) => setQuantity(index, quantity)}
                    onRemove={() => replaceLines((all) => all.filter((_, i) => i !== index))}
                  />
                ))}
              </ol>
            )}
          </Card>
        </div>
      )}

      {stage !== "sent" || listening ? (
        <>
          {/* Room for the dock, so the last line is never under it. */}
          <div aria-hidden className="h-60" />
          <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 shadow-pop backdrop-blur">
            <div className="mx-auto max-w-2xl px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={toggle}
                  disabled={speechOff}
                  aria-pressed={listening}
                  aria-label={listening ? t("Stop the mic") : t("Start the mic")}
                  className={`relative grid h-16 w-16 shrink-0 place-items-center rounded-full shadow-pop transition-transform active:scale-95 disabled:opacity-50 ${
                    listening ? "bg-brand-strong text-on-brand" : "bg-brand-vivid text-on-brand-vivid"
                  }`}
                >
                  {listening && (
                    <span
                      ref={ringRef}
                      aria-hidden
                      className="listening-ring absolute inset-0 rounded-full border-4 border-brand"
                    />
                  )}
                  {listening ? <StopIcon size={26} /> : <MicIcon size={28} strokeWidth={2} />}
                </button>
                <div className="min-w-0 flex-1">
                  <p role="status" className={`flex items-center gap-2 text-[17px] font-semibold ${status.className}`}>
                    {speaking && !shownNotice && (
                      <span className="speaking-bars" aria-hidden>
                        <span />
                        <span />
                        <span />
                      </span>
                    )}
                    {/* A notice may run to two lines, so a long item name is not cut off. */}
                    <span className={shownNotice ? "line-clamp-2" : "truncate"}>
                      {t(status.text)}
                      <SignInAgain notice={shownNotice} />
                    </span>
                  </p>
                  <p className="truncate text-[15px] text-ink-2">
                    {heard ? `“${toLatin(heard)}”` : t("What you say appears here")}
                  </p>
                  {action && (
                    <p key={action.id} className="rise truncate text-sm font-medium text-brand">
                      {action.text}
                    </p>
                  )}
                </div>
              </div>
              <Waveform
                mode={speaking ? "playback" : listening ? "live" : "idle"}
                getAnalyser={() => recorderRef.current?.getAnalyser() ?? null}
                playback={playback}
                label={speaking ? t("The app's voice") : listening ? t("Your voice") : t("Waveform")}
                className="mt-2 h-8"
              />
              {stage === "review" ? (
                <Button
                  size="lg"
                  className="mt-3 w-full"
                  disabled={!ready || busy}
                  onClick={() => {
                    setNotice(null);
                    enqueue(() => sendOrder());
                  }}
                >
                  <CheckIcon size={20} />
                  {distributorCount > 1 ? t("Send both orders") : t("Send")}
                </Button>
              ) : stage === "listening" ? (
                <Button
                  variant="secondary"
                  size="lg"
                  className="mt-3 w-full"
                  disabled={busy || lines.length === 0}
                  onClick={() => {
                    setNotice(null);
                    enqueue(() => readBack());
                  }}
                >
                  <SpeakerIcon size={20} />
                  {t("Done: read it back")}
                </Button>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
