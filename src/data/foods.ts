import type { FoodRecord, Nutrients } from '../db/types'
import { DISH_SOURCE, FOOD_SOURCE, serving, unit, type Row, type Values } from './food-types'
import { EXTRA_ROWS } from './foods-extra'

export { FOOD_SOURCE, DISH_SOURCE } from './food-types'

const ROWS: Row[] = [
  ['chicken-breast-raw', 'חזה עוף נא', 'Chicken breast, raw', 'protein', ['עוף', 'chicken'], [120, 22.5, 0, 2.6, 0, 0, 65], [serving('fillet', 'פילה', 'fillet', 170)]],
  ['chicken-breast-cooked', 'חזה עוף מבושל', 'Chicken breast, cooked', 'protein', ['עוף מבושל'], [165, 31, 0, 3.6, 0, 0, 74], [serving('fillet', 'פילה', 'fillet', 140)]],
  ['chicken-thigh', 'שוק עוף', 'Chicken thigh', 'protein', ['כרע עוף'], [209, 26, 0, 10.9, 0, 0, 88], [serving('unit', 'יחידה', 'piece', 100)]],
  ['egg-whole', 'ביצה', 'Egg, whole', 'protein', ['ביצים', 'egg'], [143, 12.6, 0.7, 9.5, 0, 0.4, 142], unit('ביצה', 'egg', 50)],
  ['egg-white', 'חלבון ביצה', 'Egg white', 'protein', ['לבן ביצה'], [52, 10.9, 0.7, 0.2, 0, 0.7, 166], unit('חלבון', 'white', 33)],
  ['salmon', 'סלמון', 'Salmon', 'protein', ['דג סלמון'], [208, 20, 0, 13, 0, 0, 59], [serving('fillet', 'פילה', 'fillet', 150)]],
  ['tuna-water', 'טונה במים', 'Tuna, canned in water', 'protein', ['טונה'], [116, 25.5, 0, 0.8, 0, 0, 247], [serving('can', 'קופסה', 'can', 112)]],
  ['beef-ground', 'בקר טחון 85%', 'Ground beef, 85% lean', 'protein', ['בשר טחון'], [250, 26, 0, 15, 0, 0, 75]],
  ['turkey-breast', 'חזה הודו', 'Turkey breast', 'protein', ['הודו'], [135, 30, 0, 1, 0, 0, 63], [serving('fillet', 'פילה', 'fillet', 150)]],
  ['tofu-firm', 'טופו', 'Tofu, firm', 'protein', ['טופו מוצק'], [144, 17.3, 2.8, 8.7, 2.3, 0.6, 14], [serving('block', 'חצי קובייה', 'half block', 100)]],
  ['whey', 'אבקת חלבון', 'Whey protein powder', 'protein', ['whey', 'אבקת חלבון מי גבינה'], [400, 80, 8, 6, 0, 4, 300], [serving('scoop', 'כף', 'scoop', 30)]],
  ['lentils-cooked', 'עדשים מבושלות', 'Lentils, cooked', 'carbs', ['עדשים'], [116, 9, 20, 0.4, 7.9, 1.8, 2], [serving('cup', 'כוס', 'cup', 198)]],
  ['chickpeas-cooked', 'חומוס גרגרים מבושל', 'Chickpeas, cooked', 'carbs', ['גרגרי חומוס'], [164, 8.9, 27.4, 2.6, 7.6, 4.8, 7], [serving('cup', 'כוס', 'cup', 164)]],
  ['black-beans', 'שעועית שחורה מבושלת', 'Black beans, cooked', 'carbs', ['שעועית'], [132, 8.9, 23.7, 0.5, 8.7, 0.3, 1], [serving('cup', 'כוס', 'cup', 172)]],
  ['rice-white-cooked', 'אורז לבן מבושל', 'White rice, cooked', 'carbs', ['אורז'], [130, 2.7, 28.2, 0.3, 0.4, 0.1, 1], [serving('cup', 'כוס', 'cup', 158)]],
  ['rice-brown-cooked', 'אורז מלא מבושל', 'Brown rice, cooked', 'carbs', ['אורז מלא'], [123, 2.7, 25.6, 1, 1.6, 0.2, 4], [serving('cup', 'כוס', 'cup', 195)]],
  ['pasta-cooked', 'פסטה מבושלת', 'Pasta, cooked', 'carbs', ['ספגטי'], [131, 5, 25, 1.1, 1.8, 0.6, 6], [serving('cup', 'כוס', 'cup', 140)]],
  ['bread-wholewheat', 'לחם מחיטה מלאה', 'Whole wheat bread', 'carbs', ['לחם'], [247, 13, 41, 3.4, 7, 6, 400], unit('פרוסה', 'slice', 30)],
  ['pita', 'פיתה', 'Pita bread', 'carbs', ['לחם פיתה'], [275, 9.1, 55.7, 1.2, 2.4, 1.6, 542], unit('פיתה', 'pita', 60)],
  ['oats-dry', 'שיבולת שועל יבשה', 'Oats, dry', 'carbs', ['קוואקר'], [389, 16.9, 66.3, 6.9, 10.6, 0, 2], [serving('cup', 'כוס', 'cup', 80)]],
  ['quinoa-cooked', 'קינואה מבושלת', 'Quinoa, cooked', 'carbs', ['קינואה'], [120, 4.4, 21.3, 1.9, 2.8, 0.9, 7], [serving('cup', 'כוס', 'cup', 185)]],
  ['potato-boiled', 'תפוח אדמה מבושל', 'Potato, boiled', 'carbs', ['תפוח אדמה'], [87, 1.9, 20.1, 0.1, 1.8, 0.9, 4], unit('בינוני', 'medium', 150)],
  ['sweet-potato', 'בטטה אפויה', 'Sweet potato, baked', 'carbs', ['בטטה'], [90, 2, 20.7, 0.2, 3.3, 6.5, 36], unit('בינוני', 'medium', 150)],
  ['couscous-cooked', 'קוסקוס מבושל', 'Couscous, cooked', 'carbs', ['קוסקוס'], [112, 3.8, 23.2, 0.2, 1.4, 0.1, 5], [serving('cup', 'כוס', 'cup', 157)]],
  ['banana', 'בננה', 'Banana', 'fruit', ['בננות'], [89, 1.1, 22.8, 0.3, 2.6, 12.2, 1], unit('בינונית', 'medium', 118)],
  ['apple', 'תפוח', 'Apple', 'fruit', ['תפוחים'], [52, 0.3, 13.8, 0.2, 2.4, 10.4, 1], unit('בינוני', 'medium', 182)],
  ['orange', 'תפוז', 'Orange', 'fruit', ['תפוזים'], [47, 0.9, 11.8, 0.1, 2.4, 9.4, 0], unit('בינוני', 'medium', 131)],
  ['strawberry', 'תות', 'Strawberry', 'fruit', ['תותים'], [32, 0.7, 7.7, 0.3, 2, 4.9, 1], [serving('cup', 'כוס', 'cup', 152)]],
  ['blueberry', 'אוכמניות', 'Blueberry', 'fruit', ['אוכמנית'], [57, 0.7, 14.5, 0.3, 2.4, 10, 1], [serving('cup', 'כוס', 'cup', 148)]],
  ['grapes', 'ענבים', 'Grapes', 'fruit', [], [69, 0.7, 18.1, 0.2, 0.9, 15.5, 2], [serving('cup', 'כוס', 'cup', 151)]],
  ['dates', 'תמרים', 'Dates', 'fruit', ['תמר'], [282, 2.5, 75, 0.4, 8, 63, 2], unit('תמר', 'date', 24)],
  ['avocado', 'אבוקדו', 'Avocado', 'fats', [], [160, 2, 8.5, 14.7, 6.7, 0.7, 7], unit('חצי', 'half', 100)],
  ['olive-oil', 'שמן זית', 'Olive oil', 'fats', ['שמן'], [884, 0, 0, 100, 0, 0, 2], [serving('tbsp', 'כף', 'tbsp', 14)]],
  ['almonds', 'שקדים', 'Almonds', 'fats', [], [579, 21.2, 21.6, 49.9, 12.5, 4.4, 1], [serving('handful', 'חופן', 'handful', 28)]],
  ['peanut-butter', 'חמאת בוטנים', 'Peanut butter', 'fats', [], [588, 25, 20, 50, 6, 9, 476], [serving('tbsp', 'כף', 'tbsp', 16)]],
  ['walnuts', 'אגוזי מלך', 'Walnuts', 'fats', [], [654, 15.2, 13.7, 65.2, 6.7, 2.6, 2], [serving('handful', 'חופן', 'handful', 28)]],
  ['tahini', 'טחינה גולמית', 'Tahini', 'fats', ['טחינה'], [595, 17, 21, 54, 9, 0.5, 115], [serving('tbsp', 'כף', 'tbsp', 15)]],
  ['hummus', 'חומוס', 'Hummus', 'fats', ['ממרח חומוס'], [166, 7.9, 14.3, 9.6, 6, 0.3, 379], [serving('tbsp', 'כף', 'tbsp', 30)]],
  ['cottage-5', 'קוטג׳ 5%', 'Cottage cheese, 5%', 'dairy', ['קוטג'], [98, 11, 3.4, 4.3, 0, 3.4, 364], [serving('cup', 'כוס', 'cup', 200)]],
  ['greek-yogurt', 'יוגורט יווני 2%', 'Greek yogurt, 2%', 'dairy', ['יוגורט'], [73, 10, 3.9, 1.9, 0, 3.2, 34], [serving('cup', 'גביע', 'cup', 170)]],
  ['milk-3', 'חלב 3%', 'Milk, 3%', 'dairy', ['חלב'], [61, 3.2, 4.8, 3.3, 0, 4.7, 43], [serving('cup', 'כוס', 'cup', 240)]],
  ['yellow-cheese', 'גבינה צהובה', 'Yellow cheese', 'dairy', ['גבינה'], [350, 24, 2, 28, 0, 1, 700], unit('פרוסה', 'slice', 28)],
  ['cucumber', 'מלפפון', 'Cucumber', 'vegetables', [], [15, 0.7, 3.6, 0.1, 0.5, 1.7, 2], unit('בינוני', 'medium', 200)],
  ['tomato', 'עגבנייה', 'Tomato', 'vegetables', ['עגבניה'], [18, 0.9, 3.9, 0.2, 1.2, 2.6, 5], unit('בינונית', 'medium', 123)],
  ['lettuce', 'חסה', 'Lettuce', 'vegetables', [], [15, 1.4, 2.9, 0.2, 1.3, 0.8, 28], [serving('cup', 'כוס', 'cup', 47)]],
  ['broccoli', 'ברוקולי', 'Broccoli', 'vegetables', [], [34, 2.8, 6.6, 0.4, 2.6, 1.7, 33], [serving('cup', 'כוס', 'cup', 91)]],
  ['carrot', 'גזר', 'Carrot', 'vegetables', ['גזרים'], [41, 0.9, 9.6, 0.2, 2.8, 4.7, 69], unit('בינוני', 'medium', 61)],
  ['pepper-red', 'פלפל אדום', 'Red pepper', 'vegetables', ['פלפל'], [31, 1, 6, 0.3, 2.1, 4.2, 4], unit('בינוני', 'medium', 119)],
  ['onion', 'בצל', 'Onion', 'vegetables', [], [40, 1.1, 9.3, 0.1, 1.7, 4.2, 4], unit('בינוני', 'medium', 110)],
  ['spinach', 'תרד', 'Spinach', 'vegetables', [], [23, 2.9, 3.6, 0.4, 2.2, 0.4, 79], [serving('cup', 'כוס', 'cup', 30)]],
  ['mushroom', 'פטריות', 'Mushrooms', 'vegetables', ['פטרייה'], [22, 3.1, 3.3, 0.3, 1, 2, 5], [serving('cup', 'כוס', 'cup', 70)]],
  ['shakshuka', 'שקשוקה (הערכה)', 'Shakshuka (estimate)', 'mixed', ['שקשוקה'], [110, 6, 5, 7, 1.2, 3, 280], [serving('portion', 'מנה', 'portion', 250)]],
  ['falafel', 'פלאפל', 'Falafel', 'mixed', [], [333, 13.3, 31.8, 17.8, 4.9, 0, 294], unit('כדור', 'ball', 17)],
  ['schnitzel', 'שניצל עוף מטוגן', 'Chicken schnitzel, fried', 'mixed', ['שניצל'], [290, 20, 14, 17, 0.8, 0.5, 400], unit('פרוסה', 'piece', 90)],
  ['protein-bar', 'חטיף חלבון', 'Protein bar', 'snacks', [], [350, 30, 40, 8, 6, 10, 300], unit('חטיף', 'bar', 60)],
  ['dark-chocolate', 'שוקולד מריר 70%', 'Dark chocolate 70%', 'snacks', ['שוקולד'], [598, 7.8, 45.9, 42.6, 10.9, 24, 20], unit('קובייה', 'square', 10)],
  ['ice-cream', 'גלידה', 'Ice cream', 'snacks', [], [207, 3.5, 23.6, 11, 0.7, 21.2, 80], [serving('scoop', 'כדור', 'scoop', 66)]],
  ['coffee-black', 'קפה שחור', 'Black coffee', 'drinks', ['קפה'], [2, 0.1, 0, 0, 0, 0, 2], [serving('cup', 'כוס', 'cup', 240)]],
  ['orange-juice', 'מיץ תפוזים', 'Orange juice', 'drinks', ['מיץ'], [45, 0.7, 10.4, 0.2, 0.2, 8.4, 1], [serving('cup', 'כוס', 'cup', 248)]],
  ['cola', 'קולה', 'Cola', 'drinks', ['משקה מוגז'], [42, 0, 10.6, 0, 0, 10.6, 4], [serving('can', 'פחית', 'can', 330)]],
  ['beer', 'בירה', 'Beer', 'drinks', [], [43, 0.5, 3.6, 0, 0, 0, 4], [serving('can', 'פחית', 'can', 330)]],
]

const ALL_ROWS: Row[] = [...ROWS, ...EXTRA_ROWS]

const FIXED_TIME = '2026-12-04T00:00:00.000Z'

function nutrients(values: Values): Nutrients {
  const [kcal, protein, carbs, fat, fiber, sugar, sodium] = values
  return { kcal, protein, carbs, fat, fiber, sugar, sodium }
}

/** Built-in library. Values are reference approximations, flagged as not verified. */
export const BUILTIN_FOODS: FoodRecord[] = ALL_ROWS.map((row) => {
  const id = row[0]
  const he = row[1]
  const en = row[2]
  const category = row[3]
  const aliases = row[4]
  const values = row[5]
  const servings = row[6]
  return {
    id: `food-${id}`,
    name: he,
    nameEn: en,
    aliases,
    per100: nutrients(values),
    servings: servings ?? [serving('hundred', '100 גרם', '100 g', 100)],
    category,
    // Composite dishes are labelled estimates in their name; keep the provenance honest.
    source: he.includes('הערכה') ? DISH_SOURCE : FOOD_SOURCE,
    verified: false,
    barcode: null,
    kind: 'generic' as const,
    favorite: false,
    createdAt: FIXED_TIME,
    updatedAt: FIXED_TIME,
  }
})

export const FOOD_COUNT = BUILTIN_FOODS.length
