"use client";

import * as Flags from "country-flag-icons/react/3x2";
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { newProfile, type Profile } from "@/lib/orientation-profile";
import { maxScores, recap, script, type Answer, type Ctx, type Input, type Option, type Question } from "./script";
import styles from "./chat.module.css";

type Message = { id: string; from: "bot" | "user"; text?: string; card?: "recap" | "done"; qid?: string; time: string };
type Phase = "chat" | "busy" | "recap" | "sending" | "done";
type Lookup = { found?: boolean; profile?: Profile };
type Result = { error?: string; step?: number; field?: string; updated?: boolean };

let counter = 0;
const uid = () => `${Date.now().toString(36)}-${counter++}`;
const now = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const bot = (text: string): Message => ({ id: uid(), from: "bot", text, time: now() });
const chip = (option: Option) => `${option.emoji ? `${option.emoji} ` : ""}${option.label}`;

function ChipLabel({ option, on }: { option: Option; on?: boolean }) {
  const Flag = option.flag ? (Flags as Record<string, Flags.FlagComponent>)[option.flag] : undefined;
  return <>{on ? "✓ " : Flag ? <Flag className={styles.flag} aria-hidden="true" /> : option.emoji ? `${option.emoji} ` : ""}{option.label}</>;
}
const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export default function ChatForm() {
  const [profile, setProfile] = useState<Profile>(newProfile);
  const [ctx, setCtx] = useState<Ctx>({ contact: "", expWanted: 0, found: false, looked: false });
  const [answered, setAnswered] = useState<string[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [queue, setQueue] = useState<Message[]>([]);
  const [phase, setPhase] = useState<Phase>("chat");
  const asked = useRef("");
  const [askedId, setAskedId] = useState("");
  const everAsked = useRef(new Set<string>());
  const reachedRecap = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  const questions = useMemo(() => script(profile, ctx), [profile, ctx]);
  const open = questions.filter((q) => !answered.includes(q.id) && !q.skip?.(profile, ctx));
  const next = open[0];
  const typing = queue.length > 0;
  const progress = phase === "done" ? 1 : answered.length / Math.max(1, answered.length + open.length);

  const say = (...lines: (string | Message)[]) =>
    setQueue((current) => [...current, ...lines.map((line) => typeof line === "string" ? bot(line) : line)]);

  // Nada "types" each queued message for a moment that grows with its length.
  useEffect(() => {
    if (!queue.length) return;
    const message = queue[0];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delay = reduced ? 150 : Math.min(1500, 450 + (message.text?.length || 40) * 14);
    const timer = setTimeout(() => {
      setMessages((current) => [...current, { ...message, time: now() }]);
      setQueue((current) => current.slice(1));
    }, delay);
    return () => clearTimeout(timer);
  }, [queue]);

  // Once Nada is done talking, she asks the next open question or shows the recap.
  useEffect(() => {
    if (phase !== "chat" || queue.length) return;
    if (next) {
      if (asked.current === next.id) return;
      asked.current = next.id;
      setAskedId(next.id);
      const { intro = [], text } = next.ask(profile, ctx);
      say(...(everAsked.current.has(next.id) ? [text] : [...intro, text]));
      everAsked.current.add(next.id);
      return;
    }
    if (asked.current === "#recap") return;
    asked.current = "#recap";
    setAskedId("#recap");
    setPhase("recap");
    if (reachedRecap.current) say("C’est modifié ✅ Voici ton récap à jour :", { ...bot(""), card: "recap" });
    else say("Et voilà, j’ai tout ce qu’il me faut ! 🎉", "Voici ton récap. Touche une ligne si tu veux modifier quelque chose 👇", { ...bot(""), card: "recap" });
    reachedRecap.current = true;
  }, [phase, queue.length, next, profile, ctx]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, queue.length, phase]);

  function edit(id: string) {
    if (phase === "busy" || phase === "sending" || phase === "done" || typing) return;
    if (!questions.some((q) => q.id === id)) return;
    setAnswered((current) => current.filter((item) => item !== id));
    asked.current = "";
    setAskedId("");
    setPhase("chat");
  }

  async function answer(q: Question, value: Answer, display: string) {
    setMessages((current) => [...current, { id: uid(), from: "user", text: display, qid: q.id, time: now() }]);
    const p: Profile = structuredClone(profile);
    const c: Ctx = { ...ctx };
    const { forget = [] } = q.apply(value, p, c) || {};
    const done = [...answered.filter((id) => !forget.includes(id) && id !== q.id), q.id];
    const reaction = q.react?.(value, p, c);
    setProfile(p);
    setCtx(c);
    setAnswered(done);
    if (reaction) say(reaction);
    if (q.id !== "contact" || c.looked) return;

    // The first contact given is used to find an existing dossier and skip what it already answers.
    setPhase("busy");
    c.looked = true;
    const contact = c.contact.includes("@") ? { email: c.contact } : { phone: c.contact };
    let found: Profile | undefined;
    try {
      const response = await fetch("/api/orientation-italy/lookup", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(contact),
      });
      const result = await response.json() as Lookup;
      if (response.ok && result.found && result.profile) found = result.profile;
    } catch {
      // Without the lookup Nada simply asks every question.
    }
    if (found) {
      const merged: Profile = { ...newProfile(), ...found, firstName: p.firstName || found.firstName };
      merged.diplomas = merged.diplomas.map((row) => ({ ...row, maxScore: row.maxScore || "20" }));
      const c2: Ctx = { ...c, found: true, expWanted: merged.experiences.length };
      const known = script(merged, c2).filter((item) => item.filled ? item.filled(merged) : true).map((item) => item.id);
      setProfile(merged);
      setCtx(c2);
      setAnswered([...new Set([...done, ...known])]);
      say(`Oh, je te reconnais ${merged.firstName} ! 🎉 J’ai retrouvé ton dossier.`, "Je ne te pose que ce qui manque 😉");
    } else {
      setCtx(c);
      say("C’est noté ✍️");
    }
    setPhase("chat");
  }

  async function submit() {
    if (phase !== "recap" || typing) return;
    setPhase("sending");
    setMessages((current) => [...current, { id: uid(), from: "user", text: "🚀 Envoyer ma demande", time: now() }]);
    const body = {
      email: ctx.contact.includes("@") ? ctx.contact : "",
      phone: ctx.contact.includes("@") ? "" : ctx.contact,
      profile,
    };
    try {
      const response = await fetch("/api/orientation-italy", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json() as Result;
      if (!response.ok && result.field === "contact") {
        // Ask for the contact again straight away instead of sending the student to the recap.
        say("Oups 😕 Je n’arrive pas à valider ton contact.");
        setAnswered((current) => current.filter((item) => item !== "contact"));
        asked.current = "";
        setAskedId("");
        setPhase("chat");
        return;
      }
      if (!response.ok) {
        say(`Oups 😕 ${result.error || "Une erreur est survenue."}`, "Touche la ligne concernée dans le récap pour corriger, puis renvoie.");
        setPhase("recap");
        return;
      }
      say(result.updated ? `C’est mis à jour, merci ${profile.firstName} ! 🙌` : `C’est envoyé, merci ${profile.firstName} ! 🙌`,
        "L’équipe JEEXPERT va étudier ton profil et t’envoyer ton rapport d’orientation personnalisé : les parcours qui te correspondent en Italie et une estimation de tes chances d’admission.",
        { ...bot(""), card: "done" });
      setPhase("done");
    } catch {
      say("Je n’arrive pas à joindre le service 😕 Vérifie ta connexion et réessaie.");
      setPhase("recap");
    }
  }

  const lastRecap = messages.findLastIndex((message) => message.card === "recap");
  const canEdit = (message: Message) => !!message.qid && !typing && (phase === "chat" || phase === "recap") && message.qid !== askedId;
  const showComposer = phase === "chat" && !typing && next && askedId === next.id;
  const input = next ? (typeof next.input === "function" ? next.input(profile, ctx) : next.input) : undefined;

  return <main className={styles.page}>
    <section className={styles.phone} aria-label="Conversation avec Nada, conseillère JEEXPERT">
      <header className={styles.header}>
        <div className={styles.avatar} aria-hidden="true">👩🏻‍💼<i /></div>
        <div className={styles.who}>
          <strong>Nada</strong>
          <span>{typing ? <em>écrit…</em> : "Conseillère virtuelle JEEXPERT · en ligne"}</span>
        </div>
        <div className={styles.progress} aria-hidden="true"><b style={{ width: `${Math.round(progress * 100)}%` }} /></div>
      </header>

      <div className={styles.thread} role="log" aria-live="polite">
        <p className={styles.day}><span>Aujourd’hui</span></p>
        {messages.map((message, index) => {
          const first = index === 0 || messages[index - 1].from !== message.from;
          if (message.card === "recap") return <Recap key={message.id} profile={profile} ctx={ctx} live={index === lastRecap && phase === "recap" && !typing} edit={edit} />;
          if (message.card === "done") return <Done key={message.id} />;
          const editable = message.from === "user" && canEdit(message);
          const body = <>
            <span className={styles.text}>{message.text}</span>
            <span className={styles.meta}>{message.time}{message.from === "user" && <span className={styles.ticks} aria-hidden="true">✓✓</span>}</span>
          </>;
          return <div key={message.id} className={`${styles.row} ${message.from === "user" ? styles.mine : ""}`}>
            {editable ? <button type="button" className={`${styles.bubble} ${first ? styles.tail : ""}`} onClick={() => edit(message.qid!)}
              title="Modifier cette réponse" aria-label={`${message.text} — modifier cette réponse`}>{body}<span className={styles.pen} aria-hidden="true">✎</span></button>
              : <div className={`${styles.bubble} ${first ? styles.tail : ""}`}>{body}</div>}
          </div>;
        })}
        {(typing || phase === "busy" || phase === "sending") && <div className={styles.row}>
          <div className={`${styles.bubble} ${styles.typing}`} aria-label="Nada écrit"><i /><i /><i /></div>
        </div>}
        <div ref={end} />
      </div>

      <footer className={styles.composer}>
        {showComposer && input && next && <Composer key={`${next.id}-${answered.length}`} input={input} profile={profile} onAnswer={(value, display) => answer(next, value, display)} />}
        {phase === "recap" && !typing && <button type="button" className={styles.send} onClick={submit}>🚀 Envoyer ma demande</button>}
        {phase === "done" && <p className={styles.closed}>Conversation terminée · Tu recevras ton rapport très bientôt 💙</p>}
      </footer>
    </section>
  </main>;
}

function Recap({ profile, ctx, live, edit }: { profile: Profile; ctx: Ctx; live: boolean; edit: (id: string) => void }) {
  return <div className={styles.row}>
    <div className={`${styles.bubble} ${styles.recap}`}>
      <strong>📋 Ton profil</strong>
      <dl>
        {recap(profile, ctx).filter((row) => row.value).map((row) => <div key={row.id + row.label}>
          <dt>{row.label}</dt>
          <dd>{live ? <button type="button" onClick={() => edit(row.id)} aria-label={`Modifier ${row.label} : ${row.value}`}>{row.value}<span aria-hidden="true">✎</span></button> : row.value}</dd>
        </div>)}
      </dl>
    </div>
  </div>;
}

function Done() {
  return <div className={styles.row}>
    <div className={`${styles.bubble} ${styles.done}`}>
      <div className={styles.confetti} aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} />)}</div>
      <span aria-hidden="true">🎓✈️</span>
      <strong>Demande envoyée !</strong>
      <p>À très vite pour la suite de ton aventure en Italie.</p>
    </div>
  </div>;
}

function Composer({ input, profile, onAnswer }: { input: Input; profile: Profile; onAnswer: (value: Answer, display: string) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [other, setOther] = useState(false);
  const [picked, setPicked] = useState<string[]>(() => input.kind !== "multi" ? []
    : input.options.filter((option) => profile.diplomas.some((row) => row.diploma === option.value) || profile.languages.some((row) => row.language === option.value)).map((option) => option.value));
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => { field.current?.focus({ preventScroll: true }); }, [other]);

  function sendText(event?: FormEvent) {
    event?.preventDefault();
    const text = value.trim();
    if (input.kind === "choice" && input.other) {
      if (!text) return setError("Écris ta réponse 🙂");
      if (input.other.list) {
        const match = input.other.list.find((option) => normalize(option.label) === normalize(text));
        if (!match) return setError("Je ne trouve pas ce pays, choisis-le dans la liste 🙂");
        return onAnswer(match.value, match.label);
      }
      return onAnswer(text, text);
    }
    if (input.kind !== "text") return;
    if (!text) return setError(input.skip ? "" : "Écris ta réponse 🙂");
    const problem = input.validate?.(text);
    if (problem) return setError(problem);
    onAnswer(text, text);
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendText(); }
  }

  const textBox = (placeholder: string, type = "text", multiline = false, list?: Option[]) => <form className={styles.inputBar} onSubmit={sendText}>
    {multiline ? <textarea ref={field} rows={2} value={value} placeholder={placeholder} maxLength={2000} aria-label={placeholder}
      onChange={(event) => { setValue(event.target.value); setError(""); }} onKeyDown={keyDown} />
      : <input ref={field} value={value} placeholder={placeholder} aria-label={placeholder} list={list ? "chat-options" : undefined}
        type={type === "email" ? "text" : type} inputMode={type === "number" ? "numeric" : type === "email" ? "email" : undefined}
        autoComplete={type === "email" ? "email" : "off"} maxLength={240} onChange={(event) => { setValue(event.target.value); setError(""); }} />}
    {list && <datalist id="chat-options">{list.map((option) => <option key={option.value} value={option.label} />)}</datalist>}
    <button type="submit" className={styles.sendIcon} aria-label="Envoyer">➤</button>
  </form>;

  const hint = error && <p className={styles.hint} role="alert">{error}</p>;

  if (input.kind === "text") return <>
    {input.skip && <div className={styles.chips}><button type="button" className={styles.chip} onClick={() => onAnswer("", input.skip!)}>⏭️ {input.skip}</button></div>}
    {hint}{textBox(input.placeholder, input.type, input.multiline)}
  </>;

  if (input.kind === "choice") return <>
    {other && input.other ? <>
      <div className={styles.chips}><button type="button" className={styles.chip} onClick={() => { setOther(false); setError(""); }}>← Retour aux choix</button></div>
      {hint}{textBox(input.other.placeholder, "text", false, input.other.list)}
    </> : <div className={styles.chips} role="group" aria-label="Réponses possibles">
      {input.options.map((option) => <button key={option.value || option.label} type="button" className={styles.chip}
        onClick={() => onAnswer(option.value, chip(option))}><ChipLabel option={option} /></button>)}
      {input.other && <button type="button" className={`${styles.chip} ${styles.ghost}`} onClick={() => setOther(true)}>＋ {input.other.label}</button>}
    </div>}
  </>;

  if (input.kind === "multi") return <>
    <div className={styles.chips} role="group" aria-label="Choix multiples">
      {input.options.map((option) => {
        const on = picked.includes(option.value);
        return <button key={option.value} type="button" aria-pressed={on} className={`${styles.chip} ${on ? styles.on : ""}`}
          onClick={() => { setError(""); setPicked(on ? picked.filter((item) => item !== option.value) : [...picked, option.value]); }}>
          <ChipLabel option={option} on={on} />
        </button>;
      })}
    </div>
    {hint}
    <button type="button" className={styles.send} disabled={picked.length < input.min}
      onClick={() => onAnswer(input.options.filter((o) => picked.includes(o.value)).map((o) => o.value), input.options.filter((o) => picked.includes(o.value)).map(chip).join(", "))}>
      {picked.length ? `${input.confirm} (${picked.length})` : "Choisis au moins une option"}
    </button>
  </>;

  if (input.kind === "diploma") return <DiplomaCard diploma={input.diploma} profile={profile} onAnswer={onAnswer} />;
  return <ExperienceCard onAnswer={onAnswer} />;
}

function DiplomaCard({ diploma, profile, onAnswer }: { diploma: string; profile: Profile; onAnswer: (value: Answer, display: string) => void }) {
  const row = profile.diplomas.find((item) => item.diploma === diploma);
  const [ongoing, setOngoing] = useState(row?.graduation === "ongoing");
  const [year, setYear] = useState(row?.graduation && row.graduation !== "ongoing" ? row.graduation : "");
  const [score, setScore] = useState(row?.score || "");
  const [max, setMax] = useState(row?.maxScore || "20");
  const [error, setError] = useState("");

  function send(event: FormEvent) {
    event.preventDefault();
    if (!ongoing && year && !/^(19|20)\d{2}$/.test(year)) return setError("L’année doit avoir 4 chiffres (ex. 2022).");
    if (score && (!Number.isFinite(Number(score.replace(",", "."))) || Number(score.replace(",", ".")) < 0 || Number(score.replace(",", ".")) > Number(max))) {
      return setError(`La moyenne doit être entre 0 et ${max}.`);
    }
    const grade = score.replace(",", ".");
    const display = [ongoing ? "⏳ En cours" : year ? `🎓 ${year}` : "", grade && `${grade}/${max}`].filter(Boolean).join(" · ") || "Je préfère passer";
    onAnswer({ graduation: ongoing ? "ongoing" : year, score: grade, maxScore: max }, display);
  }

  return <form className={styles.card} onSubmit={send}>
    <div className={styles.segment} role="group" aria-label="Statut du diplôme">
      <button type="button" aria-pressed={!ongoing} onClick={() => setOngoing(false)}>✅ Obtenu</button>
      <button type="button" aria-pressed={ongoing} onClick={() => setOngoing(true)}>⏳ En cours</button>
    </div>
    <div className={styles.cardFields}>
      {!ongoing && <label>Année<input inputMode="numeric" placeholder="2022" value={year} maxLength={4} onChange={(e) => { setYear(e.target.value.replace(/\D/g, "")); setError(""); }} /></label>}
      <label>Moyenne<span className={styles.score}>
        <input inputMode="decimal" placeholder="14,5" value={score} maxLength={6} onChange={(e) => { setScore(e.target.value); setError(""); }} />
        <select value={max} onChange={(e) => setMax(e.target.value)} aria-label="Barème">{maxScores.map((m) => <option key={m} value={m}>/ {m}</option>)}</select>
      </span></label>
    </div>
    {error && <p className={styles.hint} role="alert">{error}</p>}
    <div className={styles.cardActions}>
      <button type="button" className={styles.link} onClick={() => onAnswer({ graduation: ongoing ? "ongoing" : "", score: "", maxScore: max }, ongoing ? "⏳ En cours" : "Je préfère passer")}>Passer</button>
      <button type="submit" className={styles.send}>Valider</button>
    </div>
  </form>;
}

function ExperienceCard({ onAnswer }: { onAnswer: (value: Answer, display: string) => void }) {
  const [row, setRow] = useState({ role: "", org: "", from: "", to: "" });
  const [error, setError] = useState("");
  const set = (key: keyof typeof row, value: string) => { setRow({ ...row, [key]: value }); setError(""); };

  function send(event: FormEvent) {
    event.preventDefault();
    if (row.role.trim().length < 2) return setError("Indique au moins le poste 🙂");
    if ([row.from, row.to].some((y) => y && !/^(19|20)\d{2}$/.test(y))) return setError("Les années doivent avoir 4 chiffres.");
    const years = [row.from, row.to].filter(Boolean).join("–");
    onAnswer({ ...row, role: row.role.trim(), org: row.org.trim() }, `💼 ${row.role.trim()}${row.org.trim() ? ` chez ${row.org.trim()}` : ""}${years ? ` (${years})` : ""}`);
  }

  return <form className={styles.card} onSubmit={send}>
    <div className={styles.cardFields}>
      <label className={styles.wide}>Poste<input autoFocus placeholder="Ex. Stagiaire développeur" value={row.role} maxLength={240} onChange={(e) => set("role", e.target.value)} /></label>
      <label className={styles.wide}>Entreprise<input placeholder="Ex. Agence web" value={row.org} maxLength={240} onChange={(e) => set("org", e.target.value)} /></label>
      <label>De<input inputMode="numeric" placeholder="2023" value={row.from} maxLength={4} onChange={(e) => set("from", e.target.value.replace(/\D/g, ""))} /></label>
      <label>À<input inputMode="numeric" placeholder="En cours" value={row.to} maxLength={4} onChange={(e) => set("to", e.target.value.replace(/\D/g, ""))} /></label>
    </div>
    {error && <p className={styles.hint} role="alert">{error}</p>}
    <div className={styles.cardActions}><button type="submit" className={styles.send}>Ajouter</button></div>
  </form>;
}

