"use client";

import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";
import {
  diplomaFields, experienceFields, identityFields, newDiploma, newExperience, newLanguage, newProfile,
  spokenFields, statusFields, targetFields, validateStep, type FieldSet, type Profile,
} from "@/lib/orientation-profile";
import styles from "./orientation.module.css";

const steps = [
  ["Coordonnées", "Vos coordonnées", "Votre équipe pourra vous recontacter au sujet de votre orientation."],
  ["Situation", "Votre situation actuelle", "Parlez-nous de vos études et de ce que vous faites actuellement."],
  ["Diplômes", "Votre parcours scolaire", "Ajoutez votre bac et les diplômes que vous avez obtenus ou que vous préparez."],
  ["Expérience", "Vos expériences", "Ajoutez vos emplois ou stages, si vous en avez."],
  ["Votre projet", "Votre projet en Italie", "Indiquez les études et les domaines qui vous intéressent."],
  ["Langues", "Votre profil linguistique", "Indiquez les langues que vous parlez et vos certificats si vous en avez."],
];

type Result = { error?: string; step?: number; updated?: boolean };
type Lookup = { found?: boolean; conflict?: boolean; profile?: Profile };
type FieldProps = {
  schema: FieldSet;
  values: Record<string, unknown>;
  change: (key: string, value: string) => void;
};

function Fields({ schema, values, change }: FieldProps) {
  return <div className={styles.fields}>
    {Object.entries(schema).map(([key, field]) => {
      const rawValue = values[key];
      const value = typeof rawValue === "string" ? rawValue : "";
      const shared = { value, required: field.required, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => change(key, event.target.value) };
      return <label key={key} className={field.type === "textarea" ? styles.full : undefined}>
        <span>{field.label}{field.required && <span className={styles.required}> *</span>}</span>
        {field.hint && <small>{field.hint}</small>}
        {field.options ? <select {...shared}>
          <option value="">Sélectionner</option>
          {value && !Object.hasOwn(field.options, value) && <option value={value}>{value}</option>}
          {Object.entries(field.options).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select> : field.type === "textarea" ? <textarea {...shared} rows={3} maxLength={3000} /> :
          <input {...shared} type={field.type || "text"} placeholder={field.placeholder} min={field.min} max={field.max}
            step={key === "score" ? "0.01" : undefined} maxLength={240}
            autoComplete={key === "firstName" ? "given-name" : key === "lastName" ? "family-name" : undefined} />}
      </label>;
    })}
  </div>;
}

function Records<T extends Record<string, string>>({ rows, fields, create, set, title, add }: {
  rows: T[]; fields: FieldSet; create: () => T; set: (rows: T[]) => void; title: string; add: string;
}) {
  return <div className={styles.records}>
    {rows.map((row, index) => {
      const change = (key: string, value: string) => set(rows.map((item, i) => i === index ? { ...item, [key]: value } : item));
      const canBeOngoing = Object.hasOwn(row, "graduation");
      const schema = canBeOngoing && row.graduation === "ongoing"
        ? Object.fromEntries(Object.entries(fields).filter(([key]) => key !== "graduation"))
        : fields;
      return <fieldset key={index} className={styles.record}>
        <legend>{title} {index + 1}</legend>
        <Fields schema={schema} values={row} change={change} />
        {canBeOngoing && <label className={styles.check}>
          <input type="checkbox" checked={row.graduation === "ongoing"} onChange={(event) => change("graduation", event.target.checked ? "ongoing" : "")} />
          Études en cours
        </label>}
        <button type="button" className={styles.remove} onClick={() => set(rows.filter((_, i) => i !== index))} aria-label={`Retirer ${title.toLowerCase()} ${index + 1}`}>Retirer</button>
      </fieldset>;
    })}
    {rows.length < 15 && <button className={styles.add} type="button" onClick={() => set([...rows, create()])}>+ {add}</button>}
  </div>;
}

// The visitor picks options as chips; each selected chip opens a card to fill in for that option.
function ChipRecords<T extends Record<string, string>>({ rows, fields, field, create, set, prompt }: {
  rows: T[]; fields: FieldSet; field: string; create: () => T; set: (rows: T[]) => void; prompt: string;
}) {
  const options = fields[field].options || {};
  const rest = Object.fromEntries(Object.entries(fields).filter(([key]) => key !== field));
  const blank = create();
  const filled = (row: T) => Object.entries(row).some(([key, value]) => key !== field && value && value !== blank[key]);

  function toggle(option: string) {
    const matching = rows.filter((row) => row[field] === option);
    if (!matching.length) return set([...rows, { ...create(), [field]: option }]);
    if (matching.some(filled) && !window.confirm(`Retirer « ${options[option]} » et les informations saisies ?`)) return;
    set(rows.filter((row) => row[field] !== option));
  }

  return <div className={styles.records}>
    <div className={styles.chipGroup} role="group" aria-label={prompt}>
      <span>{prompt}</span>
      <div className={styles.chips}>
        {Object.entries(options).map(([id, label]) => {
          const selected = rows.some((row) => row[field] === id);
          return <button key={id} type="button" className={styles.chip} aria-pressed={selected} onClick={() => toggle(id)}>
            {selected && <span aria-hidden="true">✓ </span>}{label}
          </button>;
        })}
      </div>
    </div>
    {rows.map((row, index) => {
      const change = (key: string, value: string) => set(rows.map((item, i) => i === index ? { ...item, [key]: value } : item));
      const known = Object.hasOwn(options, row[field]);
      const canBeOngoing = Object.hasOwn(row, "graduation");
      const base = known ? rest : fields;
      const schema = canBeOngoing && row.graduation === "ongoing"
        ? Object.fromEntries(Object.entries(base).filter(([key]) => key !== "graduation"))
        : base;
      const title = known ? options[row[field]] : fields[field].label;
      return <fieldset key={index} className={styles.record}>
        <legend>{title}</legend>
        <Fields schema={schema} values={row} change={change} />
        {canBeOngoing && <label className={styles.check}>
          <input type="checkbox" checked={row.graduation === "ongoing"} onChange={(event) => change("graduation", event.target.checked ? "ongoing" : "")} />
          Études en cours
        </label>}
        <button type="button" className={styles.remove} onClick={() => set(rows.filter((_, i) => i !== index))} aria-label={`Retirer ${title}`}>Retirer</button>
      </fieldset>;
    })}
  </div>;
}

type PersonalLink = { id: string; profile: Profile; needsEmail: boolean };

/** `link`: the page was opened with a student’s personal link, so the dossier is already known. */
export default function OrientationForm({ link }: { link?: PersonalLink }) {
  const [submitted, setSubmitted] = useState(false);
  const [profile, setProfile] = useState<Profile>(() => link ? { ...newProfile(), ...link.profile } : newProfile());
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(link ? "Voici ce que nous savons déjà de votre profil. Vérifiez, complétez ce qui manque, puis envoyez." : "");
  const [updated, setUpdated] = useState(false);
  // The visitor first gives an e-mail or phone; the form opens once their dossier has been looked up.
  const [started, setStarted] = useState(!!link);
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);

  function focusHeading() {
    requestAnimationFrame(() => { heading.current?.focus(); heading.current?.scrollIntoView({ block: "nearest" }); });
  }

  async function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const problem = validateStep(step, profile);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    if (step < steps.length - 1) {
      setStep(step + 1);
      focusHeading();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/orientation-italy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(link ? { id: link.id, email: email.trim(), profile } : { email: email.trim(), phone: phone.trim(), profile }),
      });
      const result = await response.json() as Result;
      if (!response.ok) {
        setError(result.error || "Une erreur est survenue. Réessayez.");
        if (typeof result.step === "number") {
          setStep(result.step);
          focusHeading();
        }
        return;
      }
      setSubmitted(true);
      setUpdated(!!result.updated);
      setNotice("");
      setStarted(false);
      setStep(0);
      setProfile(newProfile());
      setEmail("");
      setPhone("");
      focusHeading();
    } catch {
      setError("Impossible de joindre le service. Vérifiez votre connexion et réessayez.");
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  // Looks up the dossier for this e-mail or phone, prefills the form when one exists, then opens it.
  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    if (!email.trim() && !phone.trim()) {
      setError("Indiquez votre e-mail ou votre numéro de téléphone.");
      return;
    }
    setError("");
    inFlight.current = true;
    setBusy(true);
    let found: Profile | undefined;
    let message = "";
    try {
      const response = await fetch("/api/orientation-italy/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), phone: phone.trim() }),
      });
      const result = await response.json() as Lookup;
      if (response.ok && result.found && result.profile) found = result.profile;
      else if (response.ok && result.conflict) message = "Ces coordonnées correspondent à plusieurs dossiers : remplissez le formulaire, notre équipe fera le rapprochement.";
    } catch {
      // The lookup is a convenience: if it fails, the visitor simply fills in an empty form.
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
    setProfile(found ? { ...newProfile(), ...found } : newProfile());
    setNotice(found
      ? "Nous avons retrouvé votre dossier : vos informations ont été préremplies. Vérifiez-les, modifiez ou complétez ce qui a changé, puis envoyez."
      : message);
    setStep(0);
    setStarted(true);
    focusHeading();
  }

  function editContact() {
    setStarted(false);
    setNotice("");
    setError("");
    focusHeading();
  }

  function change(key: string, value: string) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  const sections = [
    <Fields key="identity" schema={Object.fromEntries(Object.entries(identityFields).filter(([key]) => key !== "declaredAge" || !profile.birthday))} values={profile} change={change} />,
    <Fields key="status" schema={statusFields} values={profile} change={change} />,
    <ChipRecords key="diplomas" rows={profile.diplomas} fields={diplomaFields} field="diploma" create={newDiploma} set={(diplomas) => setProfile({ ...profile, diplomas })} prompt="Sélectionnez vos diplômes, obtenus ou en cours :" />,
    <Records key="experience" rows={profile.experiences} fields={experienceFields} create={newExperience} set={(experiences) => setProfile({ ...profile, experiences })} title="Expérience" add="Ajouter une expérience" />,
    <Fields key="target" schema={targetFields} values={profile} change={change} />,
    <ChipRecords key="languages" rows={profile.languages} fields={spokenFields} field="language" create={newLanguage} set={(languages) => setProfile({ ...profile, languages })} prompt="Sélectionnez les langues que vous parlez :" />,
  ];

  return <main className={styles.page}>
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Image src="/images/jeexpert/sidebar-logo-blue.png" alt="JEEXPERT" width={104} height={104} priority />
        <div className={styles.sidebarCopy}>
          <div className={styles.flag} aria-hidden="true"><i /><i /><i /></div>
          <div className={styles.sidebarTitle}>Orientation <br />Études en Italie</div>
          <p>Recevez un rapport personnalisé pour cibler les formations qui correspondent à votre profil.</p>
        </div>
        {!submitted && started && <nav aria-label="Étapes du formulaire" className={styles.stepNav}>
          {steps.map(([name], index) => <button key={name} type="button" disabled={index >= step || busy} aria-current={index === step ? "step" : undefined}
            onClick={() => { setStep(index); setError(""); focusHeading(); }}>
            <span>{index < step ? "✓" : index + 1}</span>{name}
          </button>)}
        </nav>}
      </aside>

      <article className={styles.card}>
        {submitted ? <div className={styles.success}>
          <span aria-hidden="true">✓</span>
          <h1 ref={heading} tabIndex={-1}>{updated ? "Votre dossier a bien été mis à jour !" : "Votre demande d’orientation a bien été reçue !"}</h1>
          <p>L’équipe JEEXPERT va étudier votre profil et vous envoyer un rapport d’orientation personnalisé. Vous y trouverez les parcours en Italie qui correspondent à votre projet et une estimation de vos chances d’admission.</p>
        </div> : !started ? <form onSubmit={start} aria-busy={busy}>
          <h1 ref={heading} tabIndex={-1}>Commençons par vos coordonnées</h1>
          <p className={styles.intro}>Si vous avez déjà un dossier chez JEEXPERT, nous le retrouverons et préremplirons le formulaire pour vous.</p>
          <div className={styles.fields}>
            <label>
              Adresse e-mail
              <input type="email" autoComplete="email" value={email} placeholder="prenom@exemple.com"
                maxLength={254} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label>
              Numéro de téléphone
              <input type="tel" autoComplete="tel" value={phone} placeholder="+216 XX XXX XXX"
                maxLength={40} onChange={(event) => setPhone(event.target.value)} />
              <small>Ajoutez l’indicatif pour un numéro hors Tunisie.</small>
            </label>
            <small className={styles.full}>Indiquez au moins un moyen de contact. Si vous avez déjà parlé à JEEXPERT, utilisez les mêmes coordonnées.</small>
          </div>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={styles.footer}>
            <button type="submit" className={styles.primary} disabled={busy}>
              {busy ? "Recherche de votre dossier…" : "Continuer"}
            </button>
          </div>
        </form> : <form onSubmit={next} aria-busy={busy}>
          <div className={styles.progress}>
            <span>Étape {step + 1} sur {steps.length}</span>
            <progress aria-label="Progression du formulaire" max={steps.length} value={step + 1} />
          </div>
          <h1 ref={heading} tabIndex={-1}>{steps[step][1]}</h1>
          <p className={styles.intro}>{steps[step][2]}</p>

          {step === 0 && !link && <div className={styles.contact}>
            <span>{[email.trim(), phone.trim()].filter(Boolean).join(" · ")}</span>
            <button type="button" onClick={editContact} disabled={busy}>Modifier</button>
          </div>}
          {step === 0 && notice && <p className={`${styles.notice} ${styles.noticeTop}`} role="status">{notice}</p>}
          {step === 0 && link?.needsEmail && <div className={styles.fields}>
            <label className={styles.full}>
              Adresse e-mail
              <small>Pour recevoir votre rapport d’orientation.</small>
              <input type="email" autoComplete="email" value={email} placeholder="prenom@exemple.com"
                maxLength={254} onChange={(event) => setEmail(event.target.value)} />
            </label>
          </div>}
          {sections[step]}

          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={styles.footer}>
            {step > 0 && <button className={styles.secondary} type="button" disabled={busy}
              onClick={() => { setStep(step - 1); setError(""); focusHeading(); }}>Retour</button>}
            <button type="submit" className={styles.primary} disabled={busy}>
              {busy ? "Envoi en cours…" : step === 5 ? "Envoyer ma demande" : "Continuer"}
            </button>
          </div>
        </form>}
      </article>
    </div>
  </main>;
}
