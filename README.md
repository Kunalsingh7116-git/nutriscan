<div align="center">

<img src="./client/public/leaf.svg" width="80" alt="NutriScan logo">

# NutriScan

### Snap a meal. Understand your nutrition. Build better habits.

Turn a single food photo into estimated calories, protein, carbs and fats, and track your daily progress in one place.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Try_Now-168363?style=for-the-badge&logo=vercel&logoColor=white)](https://nutriscan-six-theta.vercel.app/)
[![Download NutriScan v1.5 Android debug APK](https://img.shields.io/badge/Android-Download_APK-168363?style=for-the-badge&logo=android&logoColor=white)](https://github.com/Kunalsingh7116-git/nutriscan/releases/download/android-v1.5-debug/NutriScan-1.5-debug.apk)

![React](https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-4285F4?style=flat-square&logo=googlegemini&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-412991?style=flat-square&logo=openai&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white)

![Stars](https://img.shields.io/github/stars/Kunalsingh7116-git/nutriscan?style=flat-square&color=168363)
![Last Commit](https://img.shields.io/github/last-commit/Kunalsingh7116-git/nutriscan?style=flat-square&color=168363)
![License](https://img.shields.io/badge/License-Unspecified-lightgrey?style=flat-square)

<br>

<a href="https://nutriscan-six-theta.vercel.app/">
  <img src="./screenshots/web-overview.png" width="100%" alt="NutriScan dashboard showing daily nutrition, water intake, meal highlights and weekly calorie trends">
</a>

<br>
<br>

**[Explore Features](#features) · [View Screenshots](#screenshots) · [System Architecture](#architecture) · [Run Locally](#run-locally)**

</div>

---

## 🥗 Why NutriScan?

Tracking nutrition gets complicated when your lunch includes dal, rice, roti, sabzi and dessert.

Searching for every ingredient, estimating portions and entering nutritional values manually makes a simple habit difficult to maintain.

**NutriScan makes it easier.** Start with a photo, then adjust the estimate to match what you ate.

<div align="center">

<img src="./client/public/nutriscan-meal.webp" width="70%" alt="Chicken and quinoa bowl with avocado, greens and chickpeas">

*Try this chicken and quinoa bowl in the example scan. Change a portion and watch the totals update.*

</div>

<br>

| 📸 Capture | 🧠 Review | 📊 Track |
| :---: | :---: | :---: |
| Take a photo or upload one from your gallery. | Review estimated nutrition and adjust portions. | Save your meal and see your daily progress. |

> [!TIP]
> **Want to try it without creating an account?**
>
> [Open NutriScan](https://nutriscan-six-theta.vercel.app/) → **Continue as Guest** → **Food Log** → **Log Food** → **Try an example scan**.

---

<a id="screenshots"></a>

## 📱 A Look Inside

### From your first scan to your daily goals

<table>
  <tr>
    <th width="33%">01 · Scan your meal</th>
    <th width="33%">02 · Track your nutrition</th>
    <th width="33%">03 · Revisit your meals</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <a href="./screenshots/mobile-scan.png">
        <img src="./screenshots/mobile-scan.png" width="100%" alt="AI meal analysis with editable portions and estimated nutrition">
      </a>
    </td>
    <td align="center" valign="top">
      <a href="./screenshots/mobile-overview.png">
        <img src="./screenshots/mobile-overview.png" width="100%" alt="Daily calorie progress ring, protein, carbs, fats and hydration">
      </a>
    </td>
    <td align="center" valign="top">
      <a href="./screenshots/mobile-foodlog.png">
        <img src="./screenshots/mobile-foodlog.png" width="100%" alt="Food log calendar showing previous meals and logged days">
      </a>
    </td>
  </tr>
  <tr>
    <td align="center">Check estimated calories and adjust portions before saving.</td>
    <td align="center">See how today's meals contribute to your nutrition goals.</td>
    <td align="center">Find previous meals and spot gaps in your routine.</td>
  </tr>
</table>

### Small habits, more consistency

<table>
  <tr>
    <th width="50%">🔔 Smart Alerts</th>
    <th width="50%">🥑 Personal Profile</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <a href="./screenshots/mobile-alerts.png">
        <img src="./screenshots/mobile-alerts.png" width="75%" alt="NutriScan meal reminders and notification history">
      </a>
    </td>
    <td align="center" valign="top">
      <a href="./screenshots/mobile-profile.png">
        <img src="./screenshots/mobile-profile.png" width="75%" alt="Personal profile with a food avatar, streak and meal memories">
      </a>
    </td>
  </tr>
  <tr>
    <td align="center">Get timely reminders when it's easy to forget a meal.</td>
    <td align="center">Personalize your experience and revisit your progress.</td>
  </tr>
</table>

### 💻 The same experience on desktop

<div align="center">

<a href="./screenshots/web-foodlog.png">
  <img src="./screenshots/web-foodlog.png" width="100%" alt="Desktop food log displaying meal filters, dates and individual nutrition breakdowns">
</a>

*Browse your meal history, filter by meal type and review individual nutrition breakdowns.*

<sub>App screenshots use sample data. Click any screenshot to view it at full resolution.</sub>

</div>

---

<a id="features"></a>

## ✨ Key Features

- **📸 AI-powered meal scanning** — Photograph your food to estimate calories and nutrients.
- **⚖️ Editable portions** — Adjust serving sizes and remove incorrectly identified items before saving.
- **📊 Nutrition dashboard** — Monitor calories, protein, carbs, fats and seven-day calorie trends.
- **💧 Water tracking** — Log your water intake with an interactive liquid animation.
- **🍛 Food library** — Quickly log familiar Indian dishes and reuse your saved foods.
- **📅 Food calendar** — Explore previous meals by date and meal category.
- **🔔 Smart reminders** — Receive optional notifications for breakfast, lunch, snacks and dinner.
- **🔥 Daily streaks** — Keep track of your logging consistency.
- **👤 Guest access** — Explore the app without registering.
- **🔐 Account sync** — Sign in with Google or email to access your data across devices.
- **📱 Cross-platform access** — Use NutriScan through a browser, Android app or installable web app.

> [!NOTE]
> Nutrition values are AI-generated estimates. Ingredients, cooking methods and portion sizes can affect accuracy.

---

## 🌍 Available Platforms

| Platform | Availability | Get Started |
| :--- | :---: | :--- |
| 🌐 Web | Available | [Launch NutriScan](https://nutriscan-six-theta.vercel.app/) |
| 🤖 Android | v1.5 (debug) | [Download APK](https://github.com/Kunalsingh7116-git/nutriscan/releases/download/android-v1.5-debug/NutriScan-1.5-debug.apk) |
| 🍎 iPhone | Web App | [Open in Safari](https://nutriscan-six-theta.vercel.app/) → Share → Add to Home Screen |

---

<a id="architecture"></a>

## ⚙️ Under the Hood

NutriScan is a full-stack JavaScript application that combines AI image analysis, persistent meal storage, interactive data visualization and scheduled notifications.

### Tech Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| **Frontend** | React 18, JavaScript, CSS | Responsive user interface |
| **Animations** | Motion, [React Bits](./client/public/react-bits-license.txt) | Interactive controls and transitions |
| **Visualization** | Recharts | Nutrition trends and progress |
| **Backend** | Node.js, Express.js | REST APIs and application logic |
| **Database** | MongoDB, Mongoose | Users, meals and nutrition history |
| **Photos** | [Private Cloudflare R2](docs/r2-photos.md) | Direct uploads and temporary download links |
| **AI Integration** | Google Gemini, OpenAI Vision | Food recognition and nutrition estimation |
| **Authentication** | JWT, bcrypt, Google OAuth | Account access and authentication |
| **Notifications** | Web Push, Vercel Queues | Scheduled meal reminders |
| **Email** | Resend | Account verification and recovery |
| **Mobile** | Java, Android WebView, PWA | Mobile access and camera integration |
| **Deployment** | Vercel | Frontend hosting and API deployment |

### System Architecture

```mermaid
flowchart TD
    A["Web Browser / PWA"] --> C["React Frontend"]
    B["Android WebView"] --> C
    C -->|"REST API"| D["Node.js + Express"]
    D --> E["Authentication"]
    D --> F["Meal Analysis"]
    D --> G["Nutrition & Meal Logs"]
    D --> H["Reminder Scheduling"]
    E --> I["JWT / Google OAuth"]
    F --> J["Gemini / OpenAI Vision"]
    G --> K[("MongoDB")]
    C -->|"Signed PUT and GET"| R[("Private R2")]
    D -->|"Validate and save"| R
    H --> L["Vercel Queues"]
    L --> M["Web Push Notifications"]
    M --> A
```

### How a meal scan works

```mermaid
sequenceDiagram
    actor User
    participant UI as React Client
    participant API as Express API
    participant R2 as Private R2
    participant AI as Vision Model

    User->>UI: Capture or upload meal photo
    UI->>API: Request signed upload
    API-->>UI: Temporary PUT link
    UI->>R2: Upload optimized image
    UI->>API: Submit temporary key
    API->>R2: Fetch staged image
    API->>API: Validate image
    API->>AI: Request nutrition analysis
    AI-->>API: Return food and nutrient estimates
    API-->>UI: Return structured results
    UI-->>User: Display nutrition estimates
    User->>UI: Review and adjust portions
    UI->>API: Confirm and save meal
    API->>R2: Save verified copy
    API->>API: Store photo key and meal reference in MongoDB
    API-->>UI: Return saved meal
    UI-->>User: Refresh daily progress
```

### Engineering Highlights

| Challenge | Implementation | User Benefit |
| :--- | :--- | :--- |
| Uncertain AI estimates | Editable food items and serving sizes | Users can correct estimates before saving. |
| Repetitive meal logging | Reusable food entries and meal history | Familiar meals take fewer steps to log. |
| Protecting AI credentials | Server-side vision API integration | Provider keys stay outside the browser. |
| Scheduled reminders | Vercel Queues and Web Push | Meal reminders can arrive when the app is closed on supported browsers. |
| Cross-platform development | Shared React interface with an Android WebView | A consistent experience across devices. |
| Understanding nutrition history | Daily summaries and seven-day charts | Users can identify patterns over time. |

---

<a id="run-locally"></a>

## 🚀 Quick Start

<details>
<summary><strong>Run NutriScan locally</strong></summary>

### Prerequisites

- [Node.js 22](https://nodejs.org/) and npm
- [Git](https://git-scm.com/)
- [MongoDB](https://www.mongodb.com/) or MongoDB Atlas
- A Gemini or OpenAI API key for real photo analysis

Use a MongoDB replica set to support all account operations.

### 1. Clone the repository

```bash
git clone https://github.com/Kunalsingh7116-git/nutriscan.git
cd nutriscan
```

### 2. Install dependencies

```bash
npm run install-all
```

### 3. Configure environment variables

Copy the example configuration into the project root.

```bash
cp .env.example .env
```

For Windows PowerShell, use this command instead.

```powershell
Copy-Item .env.example .env
```

Generate a secure JWT secret.

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Update `.env` with your own values.

```env
# Database
MONGODB_URI=your_mongodb_connection_string

# Authentication
JWT_SECRET=your_generated_secret

# Server
PORT=5000
NODE_ENV=development

# Private image storage
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=

# AI meal analysis
GEMINI_API_KEY=
OPENAI_API_KEY=

# Optional Google authentication
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=

# Optional email delivery
RESEND_API_KEY=
ACCOUNT_EMAIL_FROM=
```

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `MONGODB_URI` | Yes | Database connection |
| `JWT_SECRET` | Yes | Authentication token signing |
| `PORT` | Default 5000 | Backend server port |
| `NODE_ENV` | Development | Runtime environment |
| `R2_ACCOUNT_ID` | Photos | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | Photos | Bucket-scoped S3 access key |
| `R2_SECRET_ACCESS_KEY` | Photos | Server-only S3 secret |
| `R2_BUCKET_NAME` | Photos | Private bucket |
| `GEMINI_API_KEY` | For scans¹ | Gemini image analysis |
| `OPENAI_API_KEY` | For scans¹ | OpenAI image analysis |
| `GEMINI_VISION_MODEL` | Optional | Gemini model selection |
| `OPENAI_VISION_MODEL` | Optional | OpenAI model selection |
| `GOOGLE_CLIENT_ID` | Optional | Google authentication |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth credentials |
| `GOOGLE_REDIRECT_URI` | Optional | OAuth callback |
| `RESEND_API_KEY` | Optional | Account emails |
| `ACCOUNT_EMAIL_FROM` | Optional | Verified sender address |

Follow the [R2 setup and migration guide](docs/r2-photos.md) before enabling photo uploads.

¹ Configure at least one vision provider for real scans. Gemini takes priority when both keys are configured. The example scan works without either key.

> [!IMPORTANT]
> Keep `.env` private. Never commit API keys, database credentials or signing secrets.

### 4. Start the application

```bash
npm run dev
```

| Service | Local URL |
| :--- | :--- |
| Frontend | http://localhost:3000 |
| Backend | http://localhost:5000 |

### 5. Run tests

```bash
npm --prefix client test -- --watchAll=false --runInBand
```

### 6. Create a production build

```bash
npm run build
```

</details>

<details>
<summary><strong>Explore the project structure</strong></summary>

```text
nutriscan/
├── android/                  # Android WebView application
├── api/                      # Vercel serverless entry points
│   ├── handler.js
│   └── meal-reminders.js
├── client/                   # React frontend
│   ├── public/               # Static assets and PWA manifest
│   ├── src/
│   │   ├── assets/           # Images and visual resources
│   │   ├── components/       # Reusable UI components
│   │   └── pages/            # Application screens
│   └── package.json
├── server/                   # Express backend
│   ├── app.js                # Express application
│   ├── database.js           # MongoDB connection
│   ├── security.js           # Security utilities
│   └── index.js              # Server entry point
├── screenshots/              # README screenshots and images
├── scripts/                  # Build and maintenance scripts
├── docs/                     # Developer documentation
├── .env.example              # Environment configuration template
├── package.json              # Dependencies and scripts
├── vercel.json               # Deployment configuration
└── README.md
```

</details>

<details>
<summary><strong>Available development commands</strong></summary>

| Command | Description |
| :--- | :--- |
| `npm run install-all` | Install frontend and backend dependencies |
| `npm run dev` | Start both development servers |
| `npm run client` | Start the React frontend |
| `npm run server` | Start the Express backend |
| `npm run build` | Generate the production frontend |
| `npm run build:vercel` | Build for Vercel deployment |
| `npm start` | Start the Express server |

</details>

### 📚 Developer Documentation

- [Development Guide](./docs/development.md)
- [Android Build Instructions](./docs/development.md#build-for-android)
- [Authentication and Account Flows](./docs/account-flows.md)
- [Vercel Deployment](./docs/development.md#deploy-on-vercel)
- [Environment Configuration](./.env.example)
- [Android Screenshot Gallery](./docs/screenshots/README.md)

---

## 🗺️ Roadmap

### Available Today

- [x] AI-powered food recognition
- [x] Editable nutrition estimates
- [x] Daily calorie and nutrient tracking
- [x] Interactive hydration tracker
- [x] Meal history and food library
- [x] Smart meal reminders
- [x] Guest access and Google authentication
- [x] Android application
- [x] Installable web application

### Future Ideas

- [ ] Android home screen widget for instant meal scanning
- [ ] Barcode scanning for packaged foods
- [ ] Weekly and monthly nutrition reports
- [ ] Personalized meal suggestions
- [ ] Nutrition history export to CSV and PDF
- [ ] Offline meal logging with automatic synchronization
- [ ] Health Connect integration
- [ ] Native iOS application

Have an idea? [Suggest a feature](https://github.com/Kunalsingh7116-git/nutriscan/issues/new).

---

## 🤝 Contributing

Contributions, bug reports and new ideas are welcome.

### 1. Fork the repository

Create your own fork using GitHub's **Fork** button and clone it locally.

### 2. Create a feature branch

```bash
git switch -c feature/your-feature-name
```

### 3. Test your changes

```bash
npm --prefix client test -- --watchAll=false --runInBand
npm run build
```

### 4. Commit and push

```bash
git add -p
git commit -m "feat: add your feature description"
git push -u origin feature/your-feature-name
```

### 5. Open a pull request

Include a short description of your changes, testing details and screenshots for any visual updates.

[Report a Bug](https://github.com/Kunalsingh7116-git/nutriscan/issues/new) · [Request a Feature](https://github.com/Kunalsingh7116-git/nutriscan/issues/new) · [View Pull Requests](https://github.com/Kunalsingh7116-git/nutriscan/pulls)

---

## 📄 License

A project-wide license has not yet been specified. Third-party libraries and assets remain subject to their respective licenses.

---

<div align="center">

<img src="./client/public/leaf.svg" width="55" alt="NutriScan logo">

## Meet the Developer

### Kunal Singh

B.Tech in Instrumentation & Control Engineering  
Netaji Subhas University of Technology, Delhi

**Backend Development · Artificial Intelligence · Full-Stack Engineering**

[![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Kunalsingh7116-git)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/kunal-singh-524360314/)
[![Portfolio](https://img.shields.io/badge/Project_Portfolio-168363?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Kunalsingh7116-git?tab=repositories)

<br>

---

### Make every meal count. 🥑

If you find NutriScan useful, consider giving the repository a ⭐

**[Launch NutriScan](https://nutriscan-six-theta.vercel.app/) · [Back to Top](#nutriscan)**

</div>
