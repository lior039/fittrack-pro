import { useEffect, useRef, useState } from 'react'
import { getTechnique } from '../catalog'
import { DRILLS, sequenceLabel } from '../drills'
import { mulberry32 } from '../timeline'
import { validateSequence } from '../safety'
import { bell, unlockAudio } from '../audio'
import { BigButton, Card, Chip, Iso, useFightProfile } from './shared'

type Mode = 'recall' | 'defense' | 'rhythm'

export function ChallengesScreen() {
  const [mode, setMode] = useState<Mode>('recall')
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Chip active={mode === 'recall'} onClick={() => setMode('recall')}>
          זכור קומבינציה
        </Chip>
        <Chip active={mode === 'defense'} onClick={() => setMode('defense')}>
          בחר הגנה
        </Chip>
        <Chip active={mode === 'rhythm'} onClick={() => setMode('rhythm')}>
          קצב
        </Chip>
      </div>
      {mode === 'recall' ? <Recall /> : mode === 'defense' ? <ChooseDefense /> : <Rhythm />}
      <p className="text-sm leading-relaxed text-muted">
        האתגרים מתמקדים בעקביות ובטכניקה, לא בכמות מכות. הקשה על המסך איננה הוכחה ליכולת הגנה.
      </p>
    </div>
  )
}

function Recall() {
  const { profile } = useFightProfile()
  const [seed, setSeed] = useState(1)
  const [phase, setPhase] = useState<'show' | 'answer' | 'result'>('show')
  const [answer, setAnswer] = useState<string[]>([])
  const pool = DRILLS.filter((d) => d.category === 'boxing' && validateSequence(d.seq, profile, { context: 'shadow', week: profile.plan.week }).ok)
  const rng = mulberry32(seed)
  const target = pool[Math.floor(rng() * pool.length)]
  useEffect(() => {
    if (phase !== 'show') return
    const id = window.setTimeout(() => setPhase('answer'), 4000)
    return () => window.clearTimeout(id)
  }, [phase, seed])
  if (!target) return <p className="text-sm text-muted">אין קומבינציות זמינות לפרופיל.</p>
  const options = [...new Set(pool.flatMap((d) => d.seq))]
  const correct = answer.join('>') === target.seq.join('>')
  return (
    <Card>
      <p className="text-base font-extrabold">זכור את הרצף ובנה אותו מחדש</p>
      {phase === 'show' ? (
        <p className="mt-3 text-2xl font-extrabold leading-snug">{sequenceLabel(target.seq)}</p>
      ) : (
        <>
          <p className="mt-2 min-h-12 rounded-2xl border border-dashed border-line p-3">{answer.length ? sequenceLabel(answer) : '…'}</p>
          {phase === 'answer' ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {options.map((id) => (
                <button key={id} type="button" className="min-h-12 rounded-full border border-line px-3 text-sm font-bold" onClick={() => setAnswer((a) => [...a, id])}>
                  {getTechnique(id)?.he}
                </button>
              ))}
            </div>
          ) : null}
        </>
      )}
      {phase === 'answer' ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigButton variant="ghost" onClick={() => setAnswer([])}>
            ניקוי
          </BigButton>
          <BigButton onClick={() => setPhase('result')} disabled={!answer.length}>
            בדיקה
          </BigButton>
        </div>
      ) : null}
      {phase === 'result' ? (
        <>
          <p className={`mt-3 text-lg font-extrabold ${correct ? 'fa-gold' : 'text-danger'}`}>{correct ? 'נכון!' : `הרצף היה: ${sequenceLabel(target.seq)}`}</p>
          <p className="mt-1 text-sm text-muted">עכשיו בצל: בצע את הרצף לאט פעמיים, וסיים בגארד.</p>
          <div className="mt-3">
            <BigButton
              onClick={() => {
                setAnswer([])
                setSeed((s) => s + 1)
                setPhase('show')
              }}
            >
              רצף נוסף
            </BigButton>
          </div>
        </>
      ) : null}
    </Card>
  )
}

const SCENARIOS = [
  {
    cue: 'יריב דמיוני שולח ג׳אב ישר לפנים, מטווח בינוני.',
    options: [
      { id: 'step-back', good: true, why: 'יציאה מהטווח היא תגובה שמרנית ופשוטה למתחילים.' },
      { id: 'parry', good: true, why: 'פארי קטן קרוב לפנים מתאים למכה ישרה. עלול להיכשל אם מושיטים את היד.' },
      { id: 'roll', good: false, why: 'רול מתאים להוק, לא למכה ישרה. מתחת לישרה הוא מכניס את הראש לקו.' },
    ],
  },
  {
    cue: 'יריב דמיוני שולח הוק קדמי לגובה הראש.',
    options: [
      { id: 'cover', good: true, why: 'כיסוי גבוה עם מרפקים צמודים הוא תגובה שמרנית להוק.' },
      { id: 'step-back', good: true, why: 'יציאה מהטווח עובדת אם מגיבים מוקדם.' },
      { id: 'parry', good: false, why: 'פארי מיועד למכות ישרות; מול הוק הוא משאיר את הצד פתוח.' },
    ],
  },
  {
    cue: 'יריב דמיוני (וירטואלי) בועט בעיטה אמצעית. תגובה בצל בלבד.',
    options: [
      { id: 'check', good: true, why: 'צ׳ק בגובה נוח בצל — אף פעם לא מול שק או קצה קשה.' },
      { id: 'step-back', good: true, why: 'יציאה מהטווח היא חלופה ללא הרמת רגל.' },
      { id: 'slip-outside', good: false, why: 'סליפ ראש לא מתאים לבעיטה לגוף; במואי תאי זהירים בתנועות ראש.' },
    ],
  },
]

function ChooseDefense() {
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const scenario = SCENARIOS[i % SCENARIOS.length]!
  const choice = scenario.options.find((o) => o.id === picked)
  return (
    <Card>
      <p className="text-sm font-bold fa-gold">אות</p>
      <p className="mt-1 text-lg font-extrabold leading-snug">{scenario.cue}</p>
      <div className="mt-3 space-y-2">
        {scenario.options.map((o) => (
          <BigButton key={o.id} variant={picked === o.id ? (o.good ? 'soft' : 'danger') : 'ghost'} onClick={() => setPicked(o.id)}>
            {getTechnique(o.id)?.he}
          </BigButton>
        ))}
      </div>
      {choice ? (
        <p className={`mt-3 text-[15px] leading-relaxed ${choice.good ? '' : 'text-danger'}`}>
          {choice.good ? 'בחירה סבירה. ' : 'לא מומלץ. '}
          {choice.why}
        </p>
      ) : null}
      <div className="mt-3">
        <BigButton
          variant="ghost"
          onClick={() => {
            setPicked(null)
            setI((x) => x + 1)
          }}
        >
          אות הבא
        </BigButton>
      </div>
    </Card>
  )
}

/** Taps along to a steady beat. Measures only the timing offset of screen taps from the beat. */
function Rhythm() {
  const [bpm, setBpm] = useState(60)
  const [running, setRunning] = useState(false)
  const startRef = useRef(0)
  const [offsets, setOffsets] = useState<number[]>([])
  const BEATS = 12
  useEffect(() => {
    if (!running) return
    const period = 60000 / bpm
    let n = 0
    const id = window.setInterval(() => {
      bell('tick', 0.7)
      n += 1
      if (n >= BEATS) {
        window.clearInterval(id)
        window.setTimeout(() => setRunning(false), period)
      }
    }, period)
    return () => window.clearInterval(id)
  }, [running, bpm])
  const start = async () => {
    await unlockAudio()
    setOffsets([])
    startRef.current = performance.now()
    setRunning(true)
  }
  const tap = () => {
    if (!running) return
    const period = 60000 / bpm
    const t = performance.now() - startRef.current
    const nearest = Math.round(t / period) * period
    setOffsets((o) => [...o, Math.round(t - nearest)])
  }
  const mean = offsets.length ? Math.round(offsets.reduce((a, b) => a + Math.abs(b), 0) / offsets.length) : null
  return (
    <Card>
      <p className="text-base font-extrabold">קצב קבוע</p>
      <p className="mt-1 text-sm text-muted">הקש על הכפתור הגדול בכל צליל. אחר כך בצע ג׳אב בצל באותו קצב.</p>
      <div className="mt-2 flex gap-2">
        {[60, 80, 100].map((b) => (
          <Chip key={b} active={bpm === b} onClick={() => setBpm(b)}>
            <Iso>{`${b} BPM`}</Iso>
          </Chip>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {running ? (
          <button type="button" onPointerDown={tap} className="h-32 w-full rounded-3xl bg-accent text-2xl font-extrabold text-accent-ink">
            הקש
          </button>
        ) : (
          <BigButton onClick={() => void start()}>התחלה ({BEATS} צלילים)</BigButton>
        )}
      </div>
      {mean !== null && !running ? (
        <p className="mt-3 text-[15px]">
          נמדד: סטייה ממוצעת של הקשות המסך מהקצב — <Iso>{`${mean} ms`}</Iso> ({offsets.length} הקשות). זו מדידה של תזמון הקשה, לא של מכות או
          הגנה.
        </p>
      ) : null}
    </Card>
  )
}
