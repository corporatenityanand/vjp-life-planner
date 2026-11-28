# Connect your iPhone: sleep and phone-free workouts

The planner is a web app, and Apple doesn't let web apps read Apple Health or Screen Time. Screen Time has no export of any kind, even for App Store apps. So the iPhone **Shortcuts** app sends the data to your Google Sheet, and the planner reads it from there.

You build four small automations, once. It takes about 10 minutes.

| What | How it gets to the planner |
|---|---|
| Sleep (from the Ultrahuman ring) | Ultrahuman → Apple Health → a Shortcut posts last night's sleep to the Sheet |
| Phone use during workouts | An automation posts each time a distracting app opens or closes |
| Workouts you don't log in the planner | An automation posts when your **Fitness** Focus turns on and off |

The results show in **Fitness › Sleep**, and the sleep summary shows on **Today**.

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

## What it can and can't see

- ✅ Each open of the apps you chose, and the time until you leave them, during a workout.
- ✅ Wake time and time asleep from any source that writes sleep to Apple Health.
- ❌ Unlocks, the lock screen, notifications you only glance at, and apps you didn't add to the automation.
- ❌ Screen Time's own totals. Apple gives no way to read them.
- ⚠️ If your phone is offline, those opens are lost. They aren't queued for later.

## Troubleshooting

- **Nothing arrives.** Run the Shortcut by hand and read the response. `Wrong token` means the token doesn't match. An HTML page instead of `{"ok":…}` means the web app isn't deployed for *Anyone*, or the URL is the old one. `Unknown health kind` means the `health` field is misspelled.
- **Sleep arrives but is missing nights.** Open Ultrahuman first so it syncs, then run the Shortcut again.
- **The planner shows old numbers.** Tap **Refresh** in Fitness › Sleep. The planner also refreshes whenever you come back to it, at most once a minute.

Data format (for reference): the Sheet's Store tab has a row `hlog` with `{ sleep: [[start, end, value]], ev: [[at, kind, app]] }`. The planner reads it but never writes it. Sleep samples are kept for 180 days and phone events for 90 days.
