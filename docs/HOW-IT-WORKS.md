# How SpaceX Launch Explorer Works — a plain-language guide

This guide explains what the app does and how its parts fit together, without
assuming any programming knowledge. Technical words are explained the first
time they appear, and there is a short glossary at the end.

---

## 1. What the app does

SpaceX Launch Explorer is a web page that lists SpaceX rocket launches. For each
launch it shows:

- the **mission name** (for example "NROL-77"),
- the **rocket** that flew it (for example "Falcon 9"),
- the **launch date**,
- a short **description** of the mission (with **Show more** when it is too long to fit),
- a small **picture**.

You can **filter** the list to one rocket, such as Falcon Heavy or Starship. You
see a few launches at first and get more by pressing **Load more**, or, after a
while, simply by **scrolling down**.

The launch information comes from a free public service called **Launch Library 2**,
run by The Space Devs. Our app doesn't store any launch data of its own: it asks
that service and displays the answers.

---

## 2. Asking politely: one small question at a time

Think of Launch Library as a **library in another city** that answers questions
by post. It's free, but it has a rule: **anyone may send at most 15 letters an
hour** (on the main server). A 16th letter gets a polite refusal ("too many
requests, please wait"), and the app then tells you so and offers a **Retry** button.

The app keeps things simple: **every letter asks for exactly 3 launches**, the same
number it shows per page. To avoid asking the same question twice, it also keeps a
**notebook** (the "cache") of every answer, so a page you've already seen can be
shown again instantly.

---

## 3. What happens when you open the page

```mermaid
sequenceDiagram
    participant You
    participant App as The app (in your browser)
    participant Notebook as Notebook (cache)
    participant Library as Launch Library (internet)

    You->>App: Open the page
    App->>Notebook: Do we already have launches?
    Notebook-->>App: Not yet
    App->>You: "Loading launches…"
    App->>Library: Please send the first 3 SpaceX launches
    App->>Library: Please send the list of SpaceX rockets
    Library-->>App: 3 launches + "the next ones are at this address"
    App->>Notebook: Write them down
    App->>You: Show the first 3
    Library-->>App: Rocket list
    App->>You: Fill the rocket dropdown
```

Step by step:

1. You open the page. You see the title, a **Rocket** dropdown, and a
   "Loading launches…" message with a small spinner.
2. Two requests go out at the same time: one for the **first 3 launches**, one
   for the **list of SpaceX rockets** (to fill the dropdown).
3. When the launches arrive, they're written into the notebook and **appear** on
   screen. The reply also says where the **next 3** can be found.
4. When the rocket list arrives, the dropdown is filled: "All Rockets", then each
   rocket alphabetically.

---

## 4. Seeing more launches: "Load more", then scrolling

Every reply from the library is one **page** of 3 launches, plus a note saying
"the next page is at this address". The app simply follows those notes in order.

| What you do | What you see | Letters sent to the library |
|---|---|---|
| Open the page | Launches 1–3 (page 1) | 1 |
| Press **Load more** | Launches 4–6 (page 2) | 1 more |
| … up to page 10 | Launches 1–30 | 10 in total |
| Scroll to the bottom | Launches 31–33 (page 11) | 1 more |
| Keep scrolling | 3 more each time | 1 more per page |

**Why the button changes to scrolling at page 10.** The assignment asks for a
**Load more** button for the first 10 pages, and **automatic loading when you
scroll** from page 11 on. After page 10, the button disappears and an invisible
marker sits just below the last launch. When you scroll near that marker, the app
notices and asks for the next page.

**When it stops.** When the library's reply has no "next page" note, every launch
has been shown, so the button (or the scrolling) stops and nothing more is requested.

**No duplicates.** Sometimes the same launch appears on two pages, for example if a
new launch was added between letters and everything shifted along by one. The app
checks each launch's unique ID and **shows each launch only once**. It also never
sends the same letter twice: while a page is on its way, extra clicks and scrolls
are ignored.

---

## 5. Picking a rocket

When you choose a rocket, say **Falcon Heavy**, from the dropdown:

1. The list is **cleared and starts again at page 1**, for that rocket only.
2. The app looks in the notebook. If you've looked at Falcon Heavy before, those
   launches appear **instantly**.
3. Either way, a letter goes to the library asking for Falcon Heavy launches.
4. If you change your mind quickly and pick **Starship** before the Falcon Heavy
   answer arrives, the late Falcon Heavy answer is **ignored for display** (it's
   still written into the notebook for later). You never see the wrong rocket's
   launches.

Choosing **All Rockets** goes back to every SpaceX launch, again starting at page 1.

**Sharing a filtered view.** The chosen rocket is written into the page address, for
example `…/?rocket=Falcon+Heavy`. Copy that address and send it to someone: it opens
with Falcon Heavy already selected. If the address names a rocket that doesn't exist,
the app quietly shows All Rockets instead. Changing the rocket doesn't clutter the
browser's Back button history.

> **Why only one "Falcon 9" in the list?** The library knows five versions of
> Falcon 9 (v1.0, v1.1, Full Thrust, Block 4, Block 5), but they all share the
> name "Falcon 9", and filtering by that name finds all of them. So the dropdown
> shows each name once: 13 rocket versions become 6 choices.

---

## 6. The notebook (cache): "show what I have, then double-check"

The notebook follows a habit borrowed from a well-known tool (Apollo's
"cache-and-network" policy). Whenever the app needs some launches:

1. **Look in the notebook.** If the answer is there, show it immediately.
2. **Always send a letter anyway**, to get the latest information.
3. **When the reply arrives,** update the notebook and the screen.
4. **If the reply fails,** keep showing the notebook's version and display a small
   note: *"Couldn't refresh launches. Showing the last loaded results."*

A few extra rules keep it tidy and polite to the library:

- **Each question has its own page in the notebook.** "All launches, page 1",
  "All launches, page 2" and "Falcon Heavy, page 1" are separate entries, so they
  never get mixed up.
- **No duplicate letters.** If two parts of the app ask the same question at the
  same moment, only one letter is sent and both get the reply.
- **The notebook normally lasts until you close or reload the page.** Nothing is saved
  on your computer afterwards. There is an optional switch (`VITE_PERSIST_LAUNCH_CACHE`)
  that keeps the launch pages in the browser's storage instead, so after a reload they
  appear instantly while fresh copies are fetched. It is off unless someone turns it on.

---

## 7. When things go wrong

| Situation | What you see |
|---|---|
| Too many requests (the hourly limit) | "The launch service is limiting requests (HTTP 429). Wait a few minutes, then try again." and a **Retry** button |
| The library's computers have a problem | "The launch service is having problems (HTTP 503). Try again shortly." and **Retry** |
| Your internet is down | "Couldn't reach the launch service. Check your connection and try again." and **Retry** |
| The reply is garbled | "Something went wrong while loading launches. Try again." and **Retry** |
| A rocket has no launches (e.g. Falcon 1) | "No launches found for Falcon 1." |
| The rocket list fails to load | A message saying so; "All Rockets" still works |
| A refresh fails, but older results exist | The older results stay, with a small "Couldn't refresh" note |

The app **never throws away launches already on screen** because something failed later.

**Missing information** is handled calmly:

| Missing | Shown instead |
|---|---|
| Mission name | "Unknown mission" |
| Rocket | "—" |
| Date | "Date TBD" |
| Description | "No details available." |
| Picture (missing or broken link) | A simple grey rocket drawing |

---

## 8. Phones, tablets and computers

| Screen | Layout |
|---|---|
| **Phone** (narrower than 768 pixels, upright or sideways) | Each launch is a **card**: picture on the left; name, rocket, date and description stacked on the right |
| **Tablet** (768–1023 pixels) | A **table** that fits the screen. Nothing scrolls sideways |
| **Computer** (1024 pixels and wider) | A **table** with all five columns visible |

If you rotate a tablet or resize the window, the layout switches straight away and
you **keep your place**: the launches already revealed stay revealed.

---

## 9. Keyboard and screen-reader users

- Everything works **without a mouse**: Tab to the rocket dropdown, type a rocket's
  name to choose it, Tab to **Load more**, press Enter.
- When Load more **disappears** after you press it (at page 10 or the last page),
  the keyboard focus moves to the **first newly shown launch**, instead of jumping
  back to the top of the page.
- Screen readers hear **"Loading launches…"**, error messages, and **"Showing 6
  launches."** after each Load more.
- The table is a real table with column headings, and each row is announced with
  its mission name.
- The spinner stops spinning if your device is set to reduce motion.

---

## 10. The pieces of the app

The code is split into layers, like departments in an office. Each one has one job.

### The departments

```mermaid
flowchart TD
    UI["Screens and widgets<br/>(components)"] --> Logic["Behaviour helpers<br/>(hooks)"]
    Logic --> Cache["Notebook<br/>(cache)"]
    Cache --> API["Post room<br/>(api)"]
    API --> Net(("Launch Library<br/>on the internet"))
    Logic -.uses.-> Utils["Small tools<br/>(utils: dates, messages)"]
```

| Department | Folder | Its one job | Everyday comparison |
|---|---|---|---|
| **Post room** | `src/api` | Sends letters to Launch Library and checks the replies make sense | The mailroom that also opens and checks the post |
| **Translator** | `src/domain` | Turns the library's complicated replies into a simple launch card | Someone who rewrites a dense report as a one-page summary |
| **Notebook** | `src/cache` | Remembers answers; "show what I have, then double-check" | A personal notebook of past answers |
| **Behaviour helpers** | `src/hooks` | Decide *when* to ask, how many to show, when to load more | The office manager deciding what happens next |
| **Screens and widgets** | `src/components` | Draw everything you see | The shop window |
| **Small tools** | `src/utils` | Format dates, write error messages | A date stamp and a template book |

### Every visible piece

| Piece | What it is | What it does |
|---|---|---|
| `App` | The whole page | Holds the title, the rocket dropdown and the launch list; remembers which rocket is selected |
| `RocketFilter` | The **Rocket** dropdown | Lists "All Rockets" plus every SpaceX rocket name; tells the page when you pick one |
| `LaunchList` | The launch area | Chooses table or cards, shows loading/empty/error messages, the Load more button or the invisible scroll marker, and moves keyboard focus when needed |
| `LaunchTable` | The table (tablet and computer) | Five columns: Mission Name, Rocket Name, Launch Date, Details, Patch |
| `LaunchCards` | The cards (phone) | The same information, one card per launch |
| `LaunchDate` | A date | Shows the date as precisely as the library knows it (minute, day, month or just year) in your local time |
| `PatchImage` | The small picture | Loads only when scrolled near; swaps in the rocket drawing if the picture is missing or broken |
| `LoadMore` | The **Load more** button, or the invisible scroll marker | Pages 1–10: a button that loads the next 3 launches. From page 10 on: an invisible marker below the last launch that loads the next page when you scroll near it |
| `StatusMessage` | A message box | Loading (with spinner), information, or error (with Retry) |
| `ExpandableText` | A mission description | Shows up to 3 lines; if the text is cut off, adds **Show more** to read it all and **Show less** to fold it again |

### The behaviour helpers (hooks), in plain words

| Helper | In plain words |
|---|---|
| `usePaginatedLaunches` | "The page turner": asks for page 1, then follows each "next page" note when you want more, removes duplicates, remembers errors |
| `useCacheAndNetwork` | "Notebook first, then post": used for the rocket list |
| `useInfiniteScroll` | "The lookout": watches the invisible marker below the last launch and says "load more" when you scroll near it |
| `useMediaQuery` | "The ruler": tells the page whether the screen is phone-sized |
| `useRocketFromUrl` | "The bookmark": keeps the chosen rocket in the page address, and reads it back from a shared link |

---

## 11. How we know it works

The project has **automatic checks (tests)** that run in seconds and use **saved
sample replies** from the library instead of the real internet. They never use up
the hourly limit, and they give the same result every time.

- **180 small and medium checks** cover each piece and how pieces work together:
  the notebook, the post room, Load more, filters, errors, phone and computer
  layouts, keyboard use.
- **7 full walk-throughs in a real (invisible) Chrome browser** click, type and
  scroll like a person on a computer, a tablet and a phone.

The README has a table linking every requirement in the specification to the
exact checks that prove it.

---

## 12. Glossary

| Word | Meaning |
|---|---|
| **API** | A service other programs can ask questions of. Here, Launch Library 2. |
| **Request** | One question sent to the API (one "letter"). |
| **Rate limit / HTTP 429** | The API's "too many letters this hour" refusal. |
| **HTTP 5xx** | "The service itself has a problem", not your fault. |
| **Cache** | The app's short-term memory of previous answers ("the notebook"). |
| **Cache-and-network** | Show the remembered answer immediately, then fetch a fresh one. |
| **Page** | 3 launches: one reply from the API, and one step of Load more or scrolling. |
| **Infinite scrolling** | More items load automatically as you scroll down. |
| **Component** | One visible building block of the page (a button, a table, a card). |
| **Hook** | A reusable piece of behaviour that components use (e.g. "watch the scroll"). |
| **Fixture** | A saved copy of a real API reply, used by the tests. |
| **Responsive** | The layout adapts to the screen size. |
| **Screen reader** | Software that reads the screen aloud for blind or low-vision users. |
| **Focus** | Which element the keyboard is currently "on". |
