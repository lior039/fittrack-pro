# התקנה באייפון ובאנדרואיד

האפליקציה היא PWA. כדי להתקין אותה על מסך הבית היא חייבת להיטען מ-**HTTPS** (או מ-localhost).
כתובת LAN כמו `http://192.168.1.20:5173` תציג את האפליקציה, אבל ספארי לא ירשום Service Worker
ולכן לא תהיה התקנה ולא עבודה אופליין.

## 1. פרסום חינמי ב-GitHub Pages

1. צרו מאגר GitHub חדש (ציבורי או פרטי עם Pages) והעלו אליו את הפרויקט:
   ```bash
   git init
   git add .
   git commit -m "FitTrack Pro 1.1"
   git branch -M main
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
2. במאגר: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. **Actions → Deploy to GitHub Pages → Run workflow**.
   התהליך מריץ `npm ci`, `npm test`, `npm run typecheck`, בונה עם
   `VITE_BASE=/<repo-name>/` ומפרסם את `dist`.
4. הכתובת תהיה `https://<user>.github.io/<repo>/`.

התהליך מוגדר ידנית בלבד (`workflow_dispatch`) — שום דבר לא מתפרסם עד שאתם מפעילים אותו.
אם השם הוא `user.github.io`, קבעו `VITE_BASE=/` בקובץ התהליך.

### חלופה: כל אחסון סטטי ב-HTTPS

```bash
VITE_BASE=/ npm run build
```

העלו את תוכן `dist/` ל-Netlify, Cloudflare Pages, Vercel או שרת סטטי. הניתוב מבוסס hash,
לכן אין צורך בכללי rewrite. השאירו `VITE_BASE=/` בשורש הדומיין.

## 2. התקנה באייפון (Safari)

1. פתחו את כתובת ה-HTTPS ב-**Safari** (לא בכרום של iOS).
2. הקישו על כפתור השיתוף (ריבוע עם חץ).
3. בחרו **"הוסף למסך הבית"** ואשרו.
4. פתחו את האפליקציה מהאייקון — היא תיפתח במסך מלא (standalone).

**מצלמה:** בפעם הראשונה שלוחצים על "פתח מצלמה" ספארי מבקש הרשאה. אם סירבתם:
Settings → Safari → Camera → Ask/Allow, או הסירו את האפליקציה והוסיפו מחדש.
אם המצלמה חסומה, אפשר תמיד לבחור תמונה מהגלריה.

**ברקוד:** ל-Safari באייפון אין `BarcodeDetector`, ולכן הסריקה היא הזנה ידנית של הספרות
וחיפוש ב-Open Food Facts.

**אזורי בטיחות:** הכותרת העליונה והניווט התחתון משתמשים ב-`env(safe-area-inset-*)`, כך שהתוכן
לא נחתך מתחת ל-Notch או לפס הבית.

## 3. התקנה באנדרואיד (Chrome)

פתחו את הכתובת ב-Chrome → תפריט → **"התקן אפליקציה"** (או באנר ההתקנה באפליקציה).

## 4. עדכון האפליקציה

ה-Service Worker מוגדר `autoUpdate` עם `skipWaiting` ו-`clientsClaim`: אחרי פרסום גרסה חדשה,
פתיחה נוספת של האפליקציה טוענת את הקבצים החדשים. הנתונים ב-IndexedDB נשמרים כי הסכימה
מתעדכנת רק בתוספת מאגרים (`DB_VERSION = 2`).

אם משהו נראה ישן: סגרו את האפליקציה מהמתג, פתחו מחדש, או נקו את האתר ב-Safari
(Settings → Safari → Advanced → Website Data). **ניקוי אתר מוחק גם את נתוני האפליקציה** —
ייצאו גיבוי JSON קודם.

## 5. גיבוי לפני עדכון

בהגדרות → גיבוי → **ייצוא**. השמירו את קובץ ה-JSON ב-iCloud Drive או במקום בטוח.
אפשר גם לייצא CSV לקריאה באקסל/Numbers.
