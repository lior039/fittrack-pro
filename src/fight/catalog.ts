/**
 * Fight Academy technique catalog. Each technique is modelled once with a stable id.
 * Sides are lead/rear; left/right is resolved from the stance only at display/render time.
 * Content is original and marked `draft` until a qualified coach review is recorded.
 */

export type Discipline = 'boxing' | 'muaythai' | 'fitness'
export type TechKind =
  | 'stance'
  | 'guard'
  | 'punch'
  | 'defense'
  | 'footwork'
  | 'kick'
  | 'knee'
  | 'check'
  | 'cue'
  | 'strength'
  | 'mobility'
export type Side = 'lead' | 'rear' | 'both' | 'none'
export type Height = 'none' | 'head' | 'body' | 'low' | 'middle' | 'high'
export type ReviewStatus = 'draft' | 'source-checked' | 'pro-reviewed'

export interface Technique {
  id: string
  he: string
  /** Text sent to the speech engine (may differ from the display label). */
  spoken: string
  en: string
  discipline: Discipline[]
  kind: TechKind
  side: Side
  height: Height
  level: 1 | 2 | 3
  /** Plan week where the technique is first taught. */
  introWeek: number
  prerequisites: string[]
  /** Allowed on the hanging bag. Defenses/footwork are allowed as movement between strikes. */
  bagOk: boolean
  /** Shadow-only (never contact). */
  shadowOnly: boolean
  /** Seconds to execute and reset at normal tempo. */
  execSec: number
  steps: string[]
  error: string
  correction: string
  selfCheck: string
  /** Hands-only substitute when the technique is blocked. */
  substitute: string | null
  /** Boxing number in the optional 1–6 notation (punches only). */
  number: number | null
  /** Motion clip id or null when only a text lesson exists. */
  clip: string | null
  review: ReviewStatus
  reference: string
  /** Discipline-specific context or boundary notes. */
  context: string
}

const REF_GENERAL =
  'מקור: ניסוח מקורי לפי עקרונות אימון אגרוף למתחילים. טרם נבדק מול מקור ספציפי וטרם נסקר על ידי מאמן.'
const REF_THAI =
  'מקור: ניסוח מקורי. יש לבדוק מול מקור מקצועי למואי תאי ולקבל סקירת מאמן לפני הפעלה מתקדמת.'

type Spec = Partial<Technique> &
  Pick<Technique, 'id' | 'he' | 'en' | 'kind' | 'steps' | 'error' | 'correction' | 'selfCheck'>

function tech(spec: Spec): Technique {
  return {
    spoken: spec.he,
    discipline: ['boxing'],
    side: 'none',
    height: 'none',
    level: 1,
    introWeek: 1,
    prerequisites: [],
    bagOk: false,
    shadowOnly: false,
    execSec: 1.5,
    substitute: null,
    number: null,
    clip: null,
    review: 'draft',
    reference: REF_GENERAL,
    context: '',
    ...spec,
  }
}

export const TECHNIQUES: Technique[] = [
  /* ---------------------------------------------------------------- stance & guard */
  tech({
    id: 'stance-boxing',
    he: 'עמידת אגרוף',
    spoken: 'עמידה',
    en: 'Boxing stance',
    kind: 'stance',
    side: 'both',
    execSec: 2,
    steps: [
      'רגל קדמית קדימה, רגל אחורית מאחור ומעט הצידה, ברוחב הכתפיים בערך.',
      'ברכיים רכות, משקל מחולק בין שתי הרגליים.',
      'עקב אחורי מורם מעט, הכתף הקדמית מעט לפנים.',
    ],
    error: 'רגליים על קו אחד, כמו על חבל.',
    correction: 'הרחב את המרווח הצידי בין הרגליים כדי לשמור על יציבות.',
    selfCheck: 'אם מישהו דוחף אותך בעדינות מהצד, אתה נשאר יציב?',
    clip: 'guard',
  }),
  tech({
    id: 'guard',
    he: 'גארד גבוה',
    spoken: 'ידיים למעלה',
    en: 'High guard',
    kind: 'guard',
    side: 'both',
    execSec: 1.5,
    bagOk: true,
    steps: [
      'שתי הכפפות בגובה הלחיים, מרפקים צמודים לצלעות.',
      'סנטר מעט למטה, מבט קדימה מעל הכפפות.',
    ],
    error: 'הכפפות יורדות לגובה החזה.',
    correction: 'הצמד את האגודלים ללחיים בין קומבינציות.',
    selfCheck: 'אחרי כל מכה, הכפפות חזרו ללחיים?',
    clip: 'guard',
  }),
  tech({
    id: 'guard-return',
    he: 'חזרה לגארד',
    spoken: 'חזרה לגארד',
    en: 'Return to guard',
    kind: 'guard',
    side: 'both',
    execSec: 1,
    bagOk: true,
    steps: ['היד שסיימה מכה חוזרת באותו מסלול אל הלחי.', 'היד השנייה נשארת למעלה כל הזמן.'],
    error: 'היד חוזרת נמוך או בקשת רחבה.',
    correction: 'החזר את היד באותו קו ישר שבו יצאה.',
    selfCheck: 'היד חזרה בקו ישר אל הלחי?',
    clip: 'guard',
  }),
  tech({
    id: 'reset-stance',
    he: 'איפוס עמידה',
    spoken: 'עמידה',
    en: 'Reset stance',
    kind: 'footwork',
    side: 'both',
    execSec: 1.5,
    bagOk: true,
    steps: ['עצור, בדוק רוחב רגליים, ברכיים רכות וגארד.', 'נשום פעם אחת לפני הפעולה הבאה.'],
    error: 'ממשיכים לפעולה הבאה בלי לבדוק את הרגליים.',
    correction: 'עצירה קצרה של שנייה, ואז ממשיכים.',
    selfCheck: 'הרגליים חזרו לרוחב העמידה?',
    clip: 'guard',
  }),
  tech({
    id: 'stance-thai',
    he: 'עמידת מואי תאי',
    spoken: 'עמידת תאי',
    en: 'Muay Thai stance',
    discipline: ['muaythai'],
    kind: 'stance',
    side: 'both',
    level: 2,
    introWeek: 7,
    prerequisites: ['stance-boxing'],
    execSec: 2,
    steps: [
      'עמידה זקופה יותר ופחות מוצלבת מבאגרוף.',
      'המשקל יותר על הרגל האחורית, הרגל הקדמית קלה.',
      'גארד גבוה, ירכיים פונות יותר קדימה.',
    ],
    error: 'עמידת אגרוף צרה ומוטה קדימה מדי.',
    correction: 'יישר מעט את הגו והעבר משקל לאחור כדי שהרגל הקדמית תהיה קלה.',
    selfCheck: 'אפשר להרים את הרגל הקדמית בלי לזוז קודם?',
    reference: REF_THAI,
    context: 'במואי תאי לא מעבירים אוטומטית רולים עמוקים או הורדות ראש גדולות מאגרוף.',
  }),

  /* --------------------------------------------------------------------- punches */
  tech({
    id: 'jab',
    he: 'ג׳אב',
    spoken: 'ג׳אב',
    en: 'Jab (lead straight)',
    kind: 'punch',
    side: 'lead',
    height: 'head',
    bagOk: true,
    execSec: 1.2,
    number: 1,
    steps: [
      'היד הקדמית יוצאת ישר מהלחי, האגרוף מסתובב בסוף התנועה.',
      'הכתף הקדמית עולה לכיסוי הסנטר, היד האחורית נשארת על הלחי.',
      'היד חוזרת באותו קו מהר כמו שיצאה.',
    ],
    error: 'המרפק נפתח הצידה לפני המכה.',
    correction: 'דמיין שהמרפק מחליק לאורך מסילה ישרה.',
    selfCheck: 'היד האחורית נשארה על הלחי במהלך הג׳אב?',
    clip: 'jab',
    context: 'באגרוף זו המכה המרכזית למדידת טווח. במואי תאי משמשת גם לפתיחה לפני בעיטה.',
  }),
  tech({
    id: 'cross',
    he: 'קרוס',
    spoken: 'קרוס',
    en: 'Cross (rear straight)',
    kind: 'punch',
    side: 'rear',
    height: 'head',
    bagOk: true,
    prerequisites: ['jab'],
    execSec: 1.4,
    number: 2,
    steps: [
      'סובב את כף הרגל האחורית והירך קדימה.',
      'היד האחורית יוצאת ישר, הכתף האחורית מגיעה לפנים.',
      'היד הקדמית נשארת על הלחי, החזרה באותו קו.',
    ],
    error: 'נטייה קדימה מעבר לברך הקדמית.',
    correction: 'הראש נשאר מעל הברך הקדמית, לא לפניה.',
    selfCheck: 'בסוף הקרוס היית מאוזן, או שנפלת קדימה?',
    clip: 'cross',
  }),
  tech({
    id: 'lead-hook',
    he: 'הוק קדמי',
    spoken: 'הוק',
    en: 'Lead hook',
    kind: 'punch',
    side: 'lead',
    height: 'head',
    bagOk: true,
    level: 2,
    introWeek: 5,
    prerequisites: ['jab', 'cross'],
    execSec: 1.5,
    number: 3,
    steps: [
      'המרפק עולה לגובה הכתף, הזרוע כמעט מקבילה לרצפה.',
      'הסיבוב מגיע מכף הרגל הקדמית והירך, לא מהזרוע בלבד.',
      'תנועה קצרה ומבוקרת, ואז חזרה לגארד.',
    ],
    error: 'הנפה רחבה מהכתף.',
    correction: 'קצר את התנועה וסובב את הגוף כיחידה אחת.',
    selfCheck: 'כף הרגל הקדמית הסתובבה יחד עם הירך?',
    clip: 'lead-hook',
  }),
  tech({
    id: 'rear-hook',
    he: 'הוק אחורי',
    spoken: 'הוק אחורי',
    en: 'Rear hook',
    kind: 'punch',
    side: 'rear',
    height: 'head',
    bagOk: true,
    level: 2,
    introWeek: 9,
    prerequisites: ['lead-hook'],
    execSec: 1.6,
    number: 4,
    steps: ['סובב את הרגל האחורית והירך.', 'המרפק בגובה הכתף, תנועה קצרה.', 'חזרה מיידית לגארד.'],
    error: 'היד הקדמית יורדת בזמן ההוק האחורי.',
    correction: 'השאר את הכפפה הקדמית צמודה ללחי.',
    selfCheck: 'הכפפה הקדמית נשארה למעלה?',
    clip: 'rear-hook',
  }),
  tech({
    id: 'lead-uppercut',
    he: 'אפרקאט קדמי',
    spoken: 'אפרקאט',
    en: 'Lead uppercut',
    kind: 'punch',
    side: 'lead',
    height: 'head',
    bagOk: true,
    level: 2,
    introWeek: 9,
    prerequisites: ['lead-hook'],
    execSec: 1.5,
    number: 5,
    steps: ['ירידה קטנה בברכיים.', 'הכפפה עולה קצר מלמטה, כף היד פונה אליך.', 'חזרה לגארד.'],
    error: 'מורידים את היד לפני המכה ומאותתים.',
    correction: 'התנועה מתחילה מהרגליים, היד לא יורדת.',
    selfCheck: 'היד יצאה ישר מהגארד בלי לרדת קודם?',
    clip: 'lead-uppercut',
  }),
  tech({
    id: 'rear-uppercut',
    he: 'אפרקאט אחורי',
    spoken: 'אפרקאט אחורי',
    en: 'Rear uppercut',
    kind: 'punch',
    side: 'rear',
    height: 'head',
    bagOk: true,
    level: 2,
    introWeek: 9,
    prerequisites: ['cross'],
    execSec: 1.5,
    number: 6,
    steps: ['סובב את הירך האחורית.', 'הכפפה עולה קצר מלמטה.', 'חזרה לגארד.'],
    error: 'נטייה קדימה ואיבוד שיווי משקל.',
    correction: 'שמור את הראש מעל המרכז, בין הרגליים.',
    selfCheck: 'נשארת מאוזן בסוף התנועה?',
    clip: 'rear-uppercut',
  }),
  tech({
    id: 'body-jab',
    he: 'ג׳אב לגוף',
    spoken: 'ג׳אב לגוף',
    en: 'Body jab',
    kind: 'punch',
    side: 'lead',
    height: 'body',
    bagOk: true,
    level: 2,
    introWeek: 6,
    prerequisites: ['jab'],
    execSec: 1.5,
    steps: ['כיפוף ברכיים, לא כיפוף גב.', 'ג׳אב ישר לגובה הגוף.', 'חזרה לגובה רגיל ולגארד.'],
    error: 'מתכופפים מהמותניים והראש יורד קדימה.',
    correction: 'הורד את הגובה דרך הברכיים בלבד.',
    selfCheck: 'הגב נשאר זקוף כשירדת?',
    clip: null,
  }),

  /* ------------------------------------------------------------------- footwork */
  tech({
    id: 'step-forward',
    he: 'צעד קדימה',
    spoken: 'צעד קדימה',
    en: 'Step forward',
    kind: 'footwork',
    side: 'both',
    bagOk: true,
    execSec: 1.2,
    steps: ['הרגל הקדמית זזה ראשונה, צעד קטן.', 'הרגל האחורית מגיעה אחריה באותו מרחק.'],
    error: 'הרגליים מתקרבות זו לזו או מצטלבות.',
    correction: 'צעדים קטנים, ושמור על רוחב העמידה אחרי כל צעד.',
    selfCheck: 'אחרי הצעד, הרגליים נשארו ברוחב העמידה?',
    clip: 'step-forward',
  }),
  tech({
    id: 'step-back',
    he: 'צעד אחורה',
    spoken: 'צעד אחורה',
    en: 'Step back',
    kind: 'footwork',
    side: 'both',
    bagOk: true,
    execSec: 1.2,
    steps: [
      'הרגל האחורית זזה ראשונה, צעד קצר ומאוזן.',
      'הרגל הקדמית נגררת אחריה לאותו מרחק.',
      'הגארד נשאר למעלה, המבט קדימה.',
    ],
    error: 'נשענים לאחור עם הגו במקום לזוז ברגליים.',
    correction: 'הראש נשאר מעל הרגליים, הרגליים מובילות.',
    selfCheck: 'אחרי הצעד, הרגליים נשארו ברוחב העמידה?',
    clip: 'step-back',
    context: 'הגנת טווח בסיסית: יציאה מטווח המכה במקום לחסום אותה.',
  }),
  tech({
    id: 'step-lead-side',
    he: 'צעד לצד הרגל הקדמית',
    spoken: 'צעד הצידה',
    en: 'Lateral step (lead side)',
    kind: 'footwork',
    side: 'lead',
    bagOk: true,
    introWeek: 4,
    prerequisites: ['step-back'],
    execSec: 1.2,
    steps: ['הרגל הקדמית זזה ראשונה לצד שלה.', 'הרגל האחורית מגיעה אחריה.'],
    error: 'הרגל האחורית מצטלבת מעל הקדמית.',
    correction: 'הרגל שקרובה לכיוון התנועה זזה ראשונה.',
    selfCheck: 'הרגליים לא הצטלבו?',
    clip: 'step-lead-side',
  }),
  tech({
    id: 'step-rear-side',
    he: 'צעד לצד הרגל האחורית',
    spoken: 'צעד לצד השני',
    en: 'Lateral step (rear side)',
    kind: 'footwork',
    side: 'rear',
    bagOk: true,
    introWeek: 4,
    prerequisites: ['step-back'],
    execSec: 1.2,
    steps: ['הרגל האחורית זזה ראשונה לצד שלה.', 'הרגל הקדמית מגיעה אחריה.'],
    error: 'הרגליים מתקרבות עד שהעמידה צרה.',
    correction: 'שמור על אותו רוחב עמידה בסוף כל צעד.',
    selfCheck: 'בסוף הצעד הייתה לך אותה עמידה כמו בהתחלה?',
    clip: null,
  }),
  tech({
    id: 'pivot',
    he: 'פיבוט על הרגל הקדמית',
    spoken: 'פיבוט',
    en: 'Lead-foot pivot',
    kind: 'footwork',
    side: 'lead',
    bagOk: true,
    level: 2,
    introWeek: 4,
    prerequisites: ['step-back'],
    execSec: 1.5,
    steps: [
      'המשקל על כרית כף הרגל הקדמית.',
      'הרגל האחורית מסתובבת בקשת קטנה סביב הרגל הקדמית.',
      'בסוף פונים לכיוון החדש בעמידה מלאה.',
    ],
    error: 'מסתובבים על העקב או מאבדים את הגארד.',
    correction: 'סובב על כרית כף הרגל, הכפפות נשארות למעלה.',
    selfCheck: 'בסוף הפיבוט היית בעמידה מלאה ומאוזנת?',
    clip: 'pivot',
  }),
  tech({
    id: 'angle-exit',
    he: 'יציאה בזווית',
    spoken: 'צא בזווית',
    en: 'Angle exit',
    kind: 'footwork',
    side: 'both',
    bagOk: true,
    level: 2,
    introWeek: 4,
    prerequisites: ['step-back', 'step-lead-side'],
    execSec: 1.6,
    steps: [
      'צעד קטן אחורה ולצד, לא בקו ישר.',
      'סיים בעמידה מלאה כשאתה פונה למרכז.',
      'הגארד נשאר למעלה לאורך כל היציאה.',
    ],
    error: 'יוצאים בקו ישר אחורה לאורך זמן.',
    correction: 'שבור את הקו: אחורה ומיד הצידה.',
    selfCheck: 'בסוף היציאה עמדת מחוץ לקו הישר של ההתחלה?',
    clip: 'angle-exit',
  }),
  tech({
    id: 'in-out',
    he: 'כניסה ויציאה מהטווח',
    spoken: 'פנימה והחוצה',
    en: 'In-and-out',
    kind: 'footwork',
    side: 'both',
    bagOk: true,
    introWeek: 2,
    prerequisites: ['step-forward', 'step-back'],
    execSec: 2,
    steps: ['צעד קטן פנימה לטווח.', 'מיד צעד החוצה.', 'עמידה מלאה בסוף.'],
    error: 'נשארים בטווח אחרי הכניסה.',
    correction: 'כל כניסה מסתיימת ביציאה מתוכננת.',
    selfCheck: 'כל כניסה הסתיימה ביציאה?',
    clip: null,
  }),

  /* -------------------------------------------------------------------- defense */
  tech({
    id: 'parry',
    he: 'פארי (הסטה)',
    spoken: 'פארי',
    en: 'Parry',
    kind: 'defense',
    side: 'rear',
    level: 1,
    introWeek: 3,
    prerequisites: ['guard'],
    execSec: 1.2,
    steps: [
      'היד האחורית מסיטה קצר את המכה הנכנסת הצידה.',
      'תנועה קטנה מהגארד, לא הושטה קדימה.',
      'היד חוזרת מיד ללחי.',
    ],
    error: 'הושטת היד קדימה לחפש את המכה.',
    correction: 'חכה שהמכה תגיע אליך, והסט קרוב לפנים.',
    selfCheck: 'היד שהסיטה חזרה מיד ללחי?',
    clip: 'parry',
    context: 'באימון יחיד זו חזרה על תגובה בלבד. היא לא מוכיחה הגנה מול יריב אמיתי.',
  }),
  tech({
    id: 'cover',
    he: 'חסימה גבוהה',
    spoken: 'כיסוי',
    en: 'High cover',
    kind: 'defense',
    side: 'both',
    introWeek: 3,
    prerequisites: ['guard'],
    execSec: 1.2,
    steps: ['הכפפות נצמדות לראש, מרפקים צמודים.', 'סנטר למטה, מבט קדימה.', 'פתיחה חזרה לגארד רגיל.'],
    error: 'עוצמים עיניים או מסתובבים הצידה.',
    correction: 'המבט נשאר על היריב הדמיוני.',
    selfCheck: 'המבט נשאר קדימה בזמן הכיסוי?',
    clip: 'cover',
  }),
  tech({
    id: 'slip-outside',
    he: 'סליפ קטן לצד הרגל האחורית',
    spoken: 'סליפ',
    en: 'Small slip (rear side)',
    kind: 'defense',
    side: 'rear',
    level: 2,
    introWeek: 4,
    prerequisites: ['guard', 'stance-boxing'],
    execSec: 1.2,
    steps: [
      'סיבוב קטן של הכתפיים והזזת הראש כמה סנטימטרים מקו המרכז.',
      'הברכיים מתכופפות מעט, הגב לא מתקפל.',
      'חזרה למרכז ולגארד.',
    ],
    error: 'הטיית ראש גדולה הצידה מהצוואר.',
    correction: 'תנועה קטנה שמגיעה מהברכיים והכתפיים, לא מהצוואר.',
    selfCheck: 'הראש זז רק מעט, והיית מאוזן?',
    clip: 'slip-rear',
    context: 'באגרוף. במואי תאי משתמשים בסליפים בזהירות רבה יותר בגלל בעיטות וברכיים.',
  }),
  tech({
    id: 'slip-inside',
    he: 'סליפ קטן לצד הרגל הקדמית',
    spoken: 'סליפ פנימה',
    en: 'Small slip (lead side)',
    kind: 'defense',
    side: 'lead',
    level: 2,
    introWeek: 4,
    prerequisites: ['slip-outside'],
    execSec: 1.2,
    steps: ['סיבוב קטן של הכתפיים לצד הקדמי.', 'הראש זז מעט מקו המרכז.', 'חזרה למרכז ולגארד.'],
    error: 'הגוף נופל קדימה מעבר לברך.',
    correction: 'הראש נשאר בתוך שטח הרגליים.',
    selfCheck: 'הראש נשאר בתוך שטח הרגליים?',
    clip: 'slip-lead',
  }),
  tech({
    id: 'pull-back',
    he: 'משיכה לאחור',
    spoken: 'משוך אחורה',
    en: 'Pull back',
    kind: 'defense',
    side: 'both',
    level: 2,
    introWeek: 5,
    prerequisites: ['step-back'],
    execSec: 1.3,
    steps: [
      'העברת משקל קטנה לרגל האחורית.',
      'הראש זז אחורה כמה סנטימטרים בלבד, הגארד למעלה.',
      'חזרה למרכז.',
    ],
    error: 'הישענות גדולה לאחור עם הסנטר למעלה.',
    correction: 'תנועה קטנה, סנטר למטה, משקל נשאר מעל הרגל האחורית.',
    selfCheck: 'הסנטר נשאר למטה כשמשכת אחורה?',
    clip: 'pull-back',
  }),
  tech({
    id: 'roll',
    he: 'רול (גלגול מתחת)',
    spoken: 'רול',
    en: 'Boxing roll',
    kind: 'defense',
    side: 'both',
    level: 3,
    introWeek: 5,
    prerequisites: ['slip-outside', 'slip-inside'],
    execSec: 1.8,
    steps: [
      'כיפוף ברכיים קטן, לא כיפוף גב.',
      'תנועת U קטנה מתחת לקו המכה הדמיונית.',
      'עלייה בצד השני בעמידה מלאה ובגארד.',
    ],
    error: 'הורדת ראש עמוקה קדימה מתחת למותניים.',
    correction: 'רול רדוד, הראש לא יורד מתחת לגובה החזה הרגיל.',
    selfCheck: 'הגב נשאר זקוף והמבט קדימה?',
    clip: 'roll',
    context: 'אגרוף בלבד. לא מעבירים רולים עמוקים למואי תאי.',
  }),

  /* ---------------------------------------------------------------- Muay Thai */
  tech({
    id: 'single-leg-balance',
    he: 'שיווי משקל על רגל אחת',
    spoken: 'רגל אחת',
    en: 'Single-leg balance',
    discipline: ['muaythai', 'fitness'],
    kind: 'mobility',
    side: 'both',
    introWeek: 7,
    execSec: 3,
    steps: ['הרם רגל אחת לגובה נוח.', 'גארד למעלה, מבט קדימה.', 'החזק שתיים-שלוש שניות והורד בשליטה.'],
    error: 'הגוף נוטה הרבה הצידה כדי לשמור על איזון.',
    correction: 'הורד את גובה הברך עד שאפשר לעמוד זקוף.',
    selfCheck: 'החזקת את הרגל בלי לקפוץ על הרגל השנייה?',
    reference: REF_THAI,
  }),
  tech({
    id: 'check',
    he: 'צ׳ק ברגל הקדמית (צל)',
    spoken: 'צ׳ק',
    en: 'Lead-leg check (shadow)',
    discipline: ['muaythai'],
    kind: 'check',
    side: 'lead',
    level: 2,
    introWeek: 7,
    prerequisites: ['stance-thai', 'single-leg-balance'],
    shadowOnly: true,
    execSec: 2,
    substitute: 'step-back',
    steps: [
      'הרם את הברך הקדמית לגובה נוח, מעט החוצה.',
      'גארד גבוה, הגו זקוף.',
      'הורד את הרגל בשליטה לעמידה מלאה.',
    ],
    error: 'הרמת רגל גבוהה מדי ואיבוד שיווי משקל.',
    correction: 'גובה נמוך ונוח בלבד, היציבות קודמת.',
    selfCheck: 'הורדת את הרגל לעמידה מלאה ומאוזנת?',
    clip: 'check',
    reference: REF_THAI,
    context: 'צל בלבד. אסור להכות או לחסום שוק מול שק, קצה קשה או מתקן.',
  }),
  tech({
    id: 'knee-shadow',
    he: 'ברך אחורית איטית (צל)',
    spoken: 'ברך איטית',
    en: 'Rear knee (slow shadow)',
    discipline: ['muaythai'],
    kind: 'knee',
    side: 'rear',
    height: 'body',
    level: 2,
    introWeek: 8,
    prerequisites: ['stance-thai', 'single-leg-balance'],
    shadowOnly: true,
    execSec: 2.5,
    substitute: 'cross',
    steps: ['העבר משקל לרגל הקדמית.', 'הברך האחורית עולה לאט לגובה נוח.', 'חזרה לעמידה מלאה.'],
    error: 'נטייה אחורה גדולה והרמה מהירה.',
    correction: 'תנועה איטית, גובה נמוך ונוח, הגארד למעלה.',
    selfCheck: 'חזרת לעמידה מלאה בלי לאבד שיווי משקל?',
    reference: REF_THAI,
    context: 'אופציונלי, צל איטי בלבד. אין ברכיים במגע.',
  }),
  tech({
    id: 'teep',
    he: 'טיפ (בעיטת דחיפה) קדמי',
    spoken: 'טיפ',
    en: 'Lead teep',
    discipline: ['muaythai'],
    kind: 'kick',
    side: 'lead',
    height: 'middle',
    level: 3,
    introWeek: 8,
    prerequisites: ['stance-thai', 'single-leg-balance'],
    bagOk: true,
    execSec: 2.5,
    substitute: 'jab',
    steps: ['הברך הקדמית עולה.', 'דחיפה קצרה עם כרית כף הרגל לגובה נוח.', 'הרגל חוזרת לעמידה.'],
    error: 'נטייה אחורה גדולה.',
    correction: 'גובה נמוך ונוח, הגו מעל הרגל העומדת.',
    selfCheck: 'נחתת בעמידה מלאה?',
    reference: REF_THAI,
  }),
  tech({
    id: 'middle-kick',
    he: 'בעיטה אמצעית אחורית',
    spoken: 'בעיטה אמצעית',
    en: 'Rear middle kick',
    discipline: ['muaythai'],
    kind: 'kick',
    side: 'rear',
    height: 'middle',
    level: 3,
    introWeek: 8,
    prerequisites: ['stance-thai', 'single-leg-balance', 'check'],
    bagOk: true,
    execSec: 3,
    substitute: 'cross',
    steps: [
      'צעד קטן החוצה עם הרגל הקדמית.',
      'סיבוב על כרית כף הרגל הקדמית, הרגל האחורית עולה רק לגובה נוח.',
      'חזרה מבוקרת לעמידה ולגארד.',
    ],
    error: 'מנסים להגיע לגובה בכוח ומאבדים שיווי משקל.',
    correction: 'גובה נוח בלבד, בלי כוח, התמקד בסיבוב ובחזרה.',
    selfCheck: 'חזרת לעמידה מלאה בלי לאבד שיווי משקל?',
    reference: REF_THAI,
    context: 'רק אם סימנת שזה נוח, למדת את התנועה, שטח המגע בשק מתאים והשטח פנוי.',
  }),
  tech({
    id: 'low-kick',
    he: 'בעיטה נמוכה',
    spoken: 'בעיטה נמוכה',
    en: 'Low kick',
    discipline: ['muaythai'],
    kind: 'kick',
    side: 'rear',
    height: 'low',
    level: 3,
    introWeek: 99,
    substitute: 'cross',
    steps: ['לא זמין בפרופיל שלך: השק תלוי גבוה מדי לבעיטות נמוכות.'],
    error: 'בעיטה לקצה התחתון של השק.',
    correction: 'לא מתרגלים בעיטות נמוכות על השק הזה.',
    selfCheck: '—',
    reference: REF_THAI,
  }),
  tech({
    id: 'high-kick',
    he: 'בעיטה גבוהה',
    spoken: 'בעיטה גבוהה',
    en: 'High kick',
    discipline: ['muaythai'],
    kind: 'kick',
    side: 'rear',
    height: 'high',
    level: 3,
    introWeek: 99,
    substitute: 'cross',
    steps: ['חסום בכל מצבי האימון. אין פתיחה אוטומטית לפי נקודות, שבועות או המלצות.'],
    error: 'כפיית גובה מעבר לגמישות הקיימת.',
    correction: 'לא מתרגלים בעיטות גבוהות.',
    selfCheck: '—',
    reference: REF_THAI,
  }),

  /* ------------------------------------------------------- virtual incoming cues */
  tech({
    id: 'cue-straight',
    he: 'אות: מכה ישרה נכנסת',
    spoken: 'ישרה נכנסת',
    en: 'Cue: incoming straight',
    kind: 'cue',
    side: 'none',
    introWeek: 3,
    execSec: 1,
    steps: ['היריב הדמיוני שולח מכה ישרה. זו קריאה לתגובה, לא פעולה שלך.'],
    error: 'מגיבים לפני שהאות הסתיים.',
    correction: 'חכה לאות המלא ורק אז הגב.',
    selfCheck: 'הגבת לאות ולא ניחשת?',
    clip: 'jab',
  }),
  tech({
    id: 'cue-hook',
    he: 'אות: הוק נכנס',
    spoken: 'הוק נכנס',
    en: 'Cue: incoming hook',
    kind: 'cue',
    side: 'none',
    level: 2,
    introWeek: 5,
    execSec: 1,
    steps: ['היריב הדמיוני שולח הוק. זו קריאה לתגובה.'],
    error: 'מגיבים בהורדת ראש עמוקה.',
    correction: 'כיסוי או רול רדוד בלבד.',
    selfCheck: 'התגובה הייתה קטנה ומאוזנת?',
  }),
  tech({
    id: 'cue-kick',
    he: 'אות: בעיטה וירטואלית נכנסת',
    spoken: 'בעיטה נכנסת',
    en: 'Cue: incoming virtual kick',
    discipline: ['muaythai'],
    kind: 'cue',
    side: 'none',
    level: 2,
    introWeek: 7,
    execSec: 1,
    steps: ['יריב דמיוני בועט. תגובה בצל בלבד.'],
    error: 'מגיבים בחסימת שוק מול חפץ קשה.',
    correction: 'תמיד בצל, לעולם לא מול שק או מתקן.',
    selfCheck: 'התגובה הייתה בצל בלבד?',
  }),

  /* ---------------------------------------------------------- strength & mobility */
  ...(
    [
      ['march', 'הליכה במקום', 'March in place', 'mobility', 'הליכה קלה במקום עם תנועת ידיים רגועה.'],
      ['shoulder-circles', 'סיבובי כתפיים', 'Shoulder circles', 'mobility', 'סיבובים איטיים בטווח נוח בלבד.'],
      ['thoracic-rotation', 'סיבובי גב עליון', 'Thoracic rotation', 'mobility', 'סיבוב איטי של הגו כשהירכיים יציבות.'],
      ['hip-circles', 'סיבובי אגן', 'Hip circles', 'mobility', 'סיבובים קטנים של האגן בטווח נוח.'],
      ['ankle-rocks', 'ניידות קרסול', 'Ankle rocks', 'mobility', 'הזזת ברך קדימה מעל כף הרגל בלי להרים עקב.'],
      ['breathing', 'נשימה רגועה', 'Easy breathing', 'mobility', 'שאיפה דרך האף, נשיפה ארוכה מהפה.'],
      ['easy-bounce', 'תנועה קלה על כריות הרגליים', 'Light bounce', 'mobility', 'תנועה קלה וקטנה במקום, בלי קפיצות גבוהות.'],
      ['squat', 'סקוואט מבוקר', 'Controlled squat', 'strength', 'ירידה איטית לעומק נוח, ברכיים בכיוון האצבעות.'],
      ['incline-pushup', 'שכיבות סמיכה בשיפוע', 'Incline push-up', 'strength', 'ידיים על משטח יציב גבוה, גוף ישר.'],
      ['dead-bug', 'דד באג', 'Dead bug', 'strength', 'שכיבה על הגב, גב תחתון צמוד לרצפה, יד ורגל נגדיות זזות לאט.'],
      ['side-plank', 'פלאנק צידי', 'Side plank', 'strength', 'על המרפק, גוף בקו ישר. אפשר על הברכיים.'],
      ['glute-bridge', 'גשר ישבן', 'Glute bridge', 'strength', 'הרמת אגן איטית מהשכיבה, בלי לקשת את הגב.'],
      ['split-stance-hold', 'החזקת עמידה מפוצלת', 'Split-stance hold', 'strength', 'עמידת צעד נמוכה ויציבה, החזקה בנשימה רגועה.'],
    ] as const
  ).map(([id, he, en, kind, step]) =>
    tech({
      id,
      he,
      en,
      discipline: ['fitness'],
      kind,
      side: 'none',
      execSec: 3,
      steps: [step, 'עצור בכל כאב. אפשר להקטין טווח או לדלג.'],
      error: 'מהירות גבוהה או טווח כואב.',
      correction: 'האט והקטן טווח לטווח נוח.',
      selfCheck: 'התנועה הייתה נוחה ובלי כאב?',
      bagOk: false,
    }),
  ),
]

export const TECH_BY_ID: ReadonlyMap<string, Technique> = new Map(TECHNIQUES.map((t) => [t.id, t]))

export function getTechnique(id: string): Technique | undefined {
  return TECH_BY_ID.get(id)
}

/** Legend for the optional 1–6 boxing notation. Kicks and defenses have no numbers. */
export const NUMBER_LEGEND = TECHNIQUES.filter((t) => t.number !== null)
  .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
  .map((t) => ({ number: t.number as number, id: t.id, he: t.he }))

export type Stance = 'orthodox' | 'southpaw'

/** Resolves lead/rear to a physical side. Independent of RTL layout. */
export function physicalSide(side: Side, stance: Stance): 'left' | 'right' | null {
  if (side === 'lead') return stance === 'orthodox' ? 'left' : 'right'
  if (side === 'rear') return stance === 'orthodox' ? 'right' : 'left'
  return null
}

export function sideLabel(side: Side, stance: Stance): string {
  const physical = physicalSide(side, stance)
  if (!physical) return ''
  const role = side === 'lead' ? 'קדמית' : 'אחורית'
  return `${role} (${physical === 'left' ? 'שמאל' : 'ימין'})`
}
