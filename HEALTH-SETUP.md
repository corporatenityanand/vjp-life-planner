# Connect your iPhone: sleep, body data and phone-free workouts

The planner is a web app, and Apple doesn't let web apps read Apple Health or Screen Time. Screen Time has no export of any kind, even for App Store apps. So the iPhone **Shortcuts** app sends the data to your Google Sheet, and the planner reads it from there.

You build a few small Shortcuts and automations, once. Sections 1–3 take about 10 minutes; section 4 (body data) about 10 more.

| What | How it gets to the planner |
|---|---|
| Sleep (from the Ultrahuman ring) | Ultrahuman → Apple Health → a Shortcut posts last night's sleep to the Sheet |
| Phone use during workouts | An automation posts each time a distracting app opens or closes |
| Workouts you don't log in the planner | An automation posts when your **Fitness** Focus turns on and off |
| Heart, activity and body composition (ring, FitDays scale, iPhone, later the Fitbit Air) | Every device writes to Apple Health → one Shortcut posts the day's numbers to the Sheet |

The results show in **Fitness** (Overview, Body, Heart, Activity, Sleep).

---

## 0. Before you start

1. **Update the Sheet script.** Open the Sheet, then go to Extensions → Apps Script. Replace `Code.gs` with the new `apps-script/Code.gs` from this repo, keeping your own `TOKEN` line. Click Save.
   Then go to **Deploy → Manage deployments → pencil icon → Version: New version → Deploy**. The URL stays the same.
2. **Ultrahuman → Apple Health.** In the Ultrahuman app, open Profile → Apple Health and allow it to write **Sleep**. Then check: open the Health app, go to Browse → Sleep → Data Sources & Access. Ultrahuman should be listed.
3. **Get your URL and token.** In the planner, open **Fitness › Sleep** and tap **Copy URL** and **Copy token**. You paste these into each Shortcut below.

> Every Shortcut below ends with the same **Get Contents of URL** step:
> - URL: your web app URL (ends in `/exec`)
> - Tap **Show More**, then set Method to **POST** and Request Body to **JSON**
> - Add the fields listed in each section. Every field is of type **Text**.

---

## 1. Morning sleep

**Make the Shortcut.** Go to Shortcuts → **+** and name it `Planner: sleep`.

1. Add **Find Health Samples**.
   - Set **Type** to **Sleep Analysis**.
   - Add a filter: **Start Date** is in the last **2** days.
   - Sort by **Start Date**, Oldest First. Leave the limit off.
2. Add **Repeat with Each** and set it to the Health Samples.
3. Inside the repeat, add **Text**. Build this line, with no spaces around the bars:
   `Start Date|End Date|Value`
   - For the dates: tap **Insert Variable → Repeat Item**, then tap the blue *Repeat Item* token and choose **Start Date**. Tap it again and set Date Format to **ISO 8601**, then turn on **Include ISO 8601 Time**. Do the same for **End Date**.
   - For the value: Repeat Item → **Value**.
4. After **End Repeat**, add **Combine Text**. Set it to Repeat Results, with the separator **New Lines**.
5. Add **Get Contents of URL** (see the box above) with these fields:
   - `token` = your token
   - `health` = `sleep`
   - `samples` = **Combined Text**
6. Optional, for the first test only: add **Show Notification** with *Contents of URL*.

**Run it once by hand** (tap ▶). iOS asks for permission to read Sleep data. Tap **Allow**. You should see `{"ok":true,"kind":"sleep","added":…}`. Then open the planner, go to Fitness › Sleep and tap **Refresh**: last night appears.

**Automate it.** iOS keeps Health data locked while the phone is locked, so a fixed-time automation fails if your phone happens to be locked at that moment. Run it after you've opened Ultrahuman instead, because that's also when the ring syncs:

1. Go to Automation → **+** → **App**. Choose **Ultrahuman**, tick **Is Closed** and untick Is Opened. Choose **Run Immediately** and turn off *Notify When Run*. Then pick `Planner: sleep`.
2. Optional backup: add Automation → **+** → **Time of Day**, set to **10:00 AM** Daily, Run Immediately, `Planner: sleep`. It works whenever the phone is unlocked at 10.

Running it more than once is fine. The Sheet ignores samples it already has.

**What the planner does with it**
- Joins your asleep stages (Core, Deep, REM, or Asleep) into the night's main sleep. Naps under 2 hours are ignored. Where the ring and the iPhone both record the same time, it's counted once.
- **Wake time** is when that sleep ended, compared with **7:00**. More than 15 minutes after counts as **overslept**; more than 15 minutes before counts as early.
- **Asleep** is the time actually asleep, compared with your goal (7 h 30 m to start). More than 15 minutes under counts as a **short night**.
- You can change the wake time, the goal and the 15-minute leeway in Fitness › Sleep › Targets.

---

## 2. App opens (screen time during workouts)

Make two Shortcuts.

**`Planner: app open`**
- **Get Contents of URL** with the fields `token` = your token, `health` = `open`, `app` = `phone`

**`Planner: app close`**
- The same, but with `health` = `close`

Then make two automations:

1. Go to Automation → **+** → **App**. Choose your distracting apps (for example Instagram, YouTube, WhatsApp, X, Safari, Chrome, LinkedIn). Tick **Is Opened** only, choose **Run Immediately**, turn off *Notify When Run*, and pick `Planner: app open`.
2. Repeat with the same apps, but tick **Is Closed** and pick `Planner: app close`.

To see app names in the planner instead of "phone", set `app` to the **Shortcut Input** variable (the app that triggered it), if your iOS version offers it in the variable list. Another way is a separate pair of automations for each app, with the app's name typed in.

These run all day. That's fine: the planner only counts the opens that fall inside a workout.

---

## 3. Workout Focus

This makes workouts count even when you don't log them in the planner (a run, a swim, MMA). Workouts you do log in Fitness already count.

1. Make two Shortcuts with **Get Contents of URL**:
   - `Planner: focus on`, with `token`, `health` = `focus-on`, `app` = `Fitness`
   - `Planner: focus off`, with `token`, `health` = `focus-off`, `app` = `Fitness`
2. Go to Automation → **+** → **Focus** → **Fitness**. Tick **When Turning On**, choose Run Immediately, and pick `Planner: focus on`.
3. Make the same automation again with **When Turning Off**, and pick `Planner: focus off`.

Turn the Fitness Focus on from Control Center when you start training. It also turns on by itself when you start a workout in the Fitness app or on an Apple Watch.

**Tip:** in Settings → Focus → Fitness, silence notifications from everything except family. You can also hide your distracting home-screen pages. That removes the reason to pick up the phone in the first place.

---

## 4. Body data: heart, activity and the scale

Every device you own (or plan to) already writes to Apple Health, so one Shortcut covers all of them. You never connect a device to the planner directly.

| Device | What reaches Apple Health | Turn it on |
|---|---|---|
| Ultrahuman ring | Sleep, heart rate, resting heart rate, HRV, temperature, steps | Ultrahuman app → Profile → Apple Health → allow everything it offers |
| FitDays scale | Weight, BMI, body fat %, lean body mass | FitDays app → **Me** → Settings → Apple Health (on some versions it's under *Third-party*) → allow all |
| iPhone | Steps, distance, flights climbed | On by default |
| Google Fitbit Air (when you buy it) | Steps, heart rate, sleep and more | Google Health app → **Connections → Apps and services → Apple Health** |

**Check it worked:** open Health → Browse → Body Measurements → Weight → *Data Sources & Access*. FitDays should be listed. Do the same for Heart → Resting Heart Rate (Ultrahuman).

**What FitDays can't send:** Apple Health has no place for muscle mass, bone mass, body water, visceral fat, protein, BMR or metabolic age. Type those into **Fitness › Body › Scale reading** after you weigh in (the boxes Apple Health already filled show a ✓ with the value). If FitDays doesn't offer Apple Health at all on your version, type weight, BMI and body fat there too.

**Two devices measuring the same thing** (ring + Fitbit, or ring + iPhone steps): the planner takes the higher daily step count rather than adding them, and averages heart readings. Apple Health's own source priority (Browse → any metric → Data Sources & Access → Edit) doesn't affect the planner.

### Make the Shortcut

Go to Shortcuts → **+** and name it `Planner: body data`.

1. Add **Find Health Samples**.
   - Set **Type** to **Steps**.
   - Add a filter: **Start Date** is in the last **3** days.
   - If you see **Group By**, set it to **Day** (fewer samples, faster). Leave the limit off.
2. Add **Add to Variable** and name the variable `Samples`.
3. Repeat steps 1–2 for each type below. The quick way: long-press the Find Health Samples action → **Duplicate**, drag the copy below the Add to Variable, change its **Type**, then duplicate the Add to Variable too.
   - Activity: **Active Energy**, **Walking + Running Distance**, **Exercise Minutes**, **Flights Climbed**
   - Heart: **Resting Heart Rate**, **Heart Rate Variability**, **Walking Heart Rate Average**, **Cardio Fitness**, **Blood Oxygen**, **Respiratory Rate**
   - Body: **Weight**, **Body Mass Index**, **Body Fat Percentage**, **Lean Body Mass**
   - Optional: **Heart Rate** (gives a daily low–high range; the ring records a lot of these, so the Shortcut takes a few seconds longer). Group it by **Hour** if offered.
   - Skip any type your iPhone doesn't list. Anything else you add still arrives and shows as "also received".
4. Add **Repeat with Each** and set it to the `Samples` variable.
5. Inside the repeat, add **Text** and build this line, with no spaces around the bars:
   `Type|Start Date|End Date|Value|Unit|Source`
   - Each word is a property of **Repeat Item**: insert Repeat Item, tap the blue token and pick the property. (If *Type* isn't offered, use *Name*.)
   - For the two dates, set Date Format to **ISO 8601** and turn on **Include ISO 8601 Time**, as in the sleep Shortcut.
6. After **End Repeat**, add **Combine Text**: Repeat Results, separator **New Lines**.
7. Add **Get Contents of URL** (see the box at the top) with:
   - `token` = your token
   - `health` = `metrics`
   - `samples` = **Combined Text**

**First run (history):** change every "last 3 days" filter to **90 days** and run it once by hand (▶). Allow Health access for each type when iOS asks. You should see `{"ok":true,"kind":"metrics","added":…}`. Then set the filters back to 3 days. (Or leave it at 90 if it stays quick.)

### Automate it

1. **Morning:** open `Planner: sleep` and add **Run Shortcut → Planner: body data** at the end. It now runs whenever you close Ultrahuman.
2. **After weighing in:** Automation → **+** → **App** → **FitDays**, tick **Is Closed** only, **Run Immediately**, turn off *Notify When Run*, pick `Planner: body data`.
3. **Evening total:** Automation → **+** → **Time of Day** → **9:00 PM**, Daily, Run Immediately, `Planner: body data`. That catches the day's final step count (it only works if the phone is unlocked at 9, which is usually the case; the next morning's run fills it in otherwise).

Re-running is safe. The Sheet keeps one summary per type, day and device, and a shorter re-post never overwrites a fuller day.

### What the planner shows

- **Overview:** steps today against your goal (10,000 to start, change it in Activity › Weekly targets), a recovery check (today's HRV and resting heart rate against your own 30-day usual), latest body numbers, sleep, and which devices have reported.
- **Body:** weight against your 72 kg target, lean mass % (lean body mass ÷ weight) against 90%, every composition number with its trend, and the scale reading form.
- **Heart / Activity:** trends for each metric. Tap any tile for 30-day, 90-day and 1-year charts.

## What it can and can't see

- ✅ Each open of the apps you chose, and the time until you leave them, during a workout.
- ✅ Wake time and time asleep from any source that writes sleep to Apple Health.
- ❌ Unlocks, the lock screen, notifications you only glance at, and apps you didn't add to the automation.
- ❌ Screen Time's own totals. Apple gives no way to read them.
- ⚠️ If your phone is offline, those opens are lost. They aren't queued for later.

## Troubleshooting

- **Nothing arrives.** Run the Shortcut by hand and read the response. `Wrong token` means the token doesn't match. An HTML page instead of `{"ok":…}` means the web app isn't deployed for *Anyone*, or the URL is the old one. `Unknown health kind` means the `health` field is misspelled.
- **Sleep arrives but is missing nights.** Open Ultrahuman first so it syncs, then run the Shortcut again.
- **A metric is missing.** Check that the Shortcut has a Find Health Samples for it, and that the device is allowed to write it (Health → Browse → the metric → Data Sources & Access).
- **The planner shows old numbers.** Tap **Refresh** in Fitness › Overview or Sleep. The planner also refreshes whenever you come back to it, at most once a minute.

Data format (for reference): the Sheet's Store tab has a row `hlog` with `{ sleep: [[start, end, value]], ev: [[at, kind, app]], q: { metric: { day: { source: [count, sum, min, max, last] } } } }`. The planner reads it but never writes it. Sleep samples are kept for 180 days, phone events for 90 days, body composition for 800 days and other metrics for 370 days. Units are converted to kg, km, kcal and °C.
