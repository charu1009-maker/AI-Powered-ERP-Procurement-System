## 📌 Problem Statement

Ai powered procurement ERP System

Traditional procurement systems are slow, manual, and inefficient, requiring companies to manually evaluate vendors, compare quotations, and make purchase decisions without data-driven insights.

## 🚀 Features

Description
🧠 AI Vendor Selection	Recommends best vendor using weighted scoring (price, rating, delivery, defect rate)
📩 RFQ System	Companies can create and send Requests for Quotations
📊 Quote Comparison	Vendors submit quotes which are automatically analyzed
🏭 Vendor Management	Vendors can register and add products
👤 Role-Based Login	Separate dashboards for Vendor and User
📈 Voting System	Users can vote and evaluate vendors
⚡ Fast API Backend	High-performance backend for all procurement operations
☁️ Firebase Integration	Cloud-based NoSQL database for real-time data


## 🏗️ Tech Stack

### Frontend
⚛️ React.js — UI development
🔗 Axios — API communication
🎯 React Router — Navigation system
🎨 CSS — Custom styling

### Backend
🐍 FastAPI — REST API framework
☁️ Firebase Firestore — Database
🧠 Python — AI scoring logic
---

## 📂 Project Structure


project-root/
│
├── backend/
│   ├── _pycache_/
│   ├── ai_engine.py
│   ├── firebase_config.py
│   ├── main.py
│   ├── requirements.txt
│   └── serviceAccountkey.json
│
├── frontend/
│   ├── dist/
│   │   ├── assets/
│   │   │   ├── index-CVKtNbrC.css
│   │   │   └── index-k7owQA3g.js
│   │   └── index.html
│   │
│   ├── node_modules/
│   ├── src/
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   └── vite.config.js
│
├── venv/
│   ├── Include/
│   ├── Lib/
│   ├── Scripts/
│   └── pyvenv.cfg
│
├── .gitattributes
├── .gitignore
└── README.md

## ⚙️ Installation & Setup

### Prerequisites
🐍 FastAPI — REST API framework
☁️ Firebase Firestore — Database
🧠 Python — AI scoring logic

### 1. Clone the Repository

git clone https://github.com/Gunavathi-projecthub/AI-Powered-erp.git
cd AI-Powered-erp

### 2. Backend Setup

bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload


Backend runs at http://127.0.0.1:8000
API docs available at http://127.0.0.1:8000/docs

### 3. Frontend Setup

bash
cd frontend
npm install
npm start


Frontend runs at http://localhost:3000

---

## 🧠 How It Works

How It Works
🔹 Vendor Flow
Vendor logs in
Adds product details
System stores vendor data in Firebase
🔹 User Flow
User selects industry (sector)
System fetches matching vendors
RFQ is created
Vendors submit quotes
🔹 AI Recommendation Flow
Backend fetches vendors + quotes
Applies weighted scoring model:
Price (40%)
Delivery time (20%)
Rating (20%)
Defect rate (10%)
Delay rate (10%)
Highest score vendor is recommended
📈 AI Scoring Formula
score =
(0.4 × price_score) +
(0.2 × delivery_score) +
(0.2 × rating) +
(0.1 × (1 - defect_rate)) +
(0.1 × (1 - delay_rate))
🌟 Novelty

Unlike traditional procurement systems, this project:

Automates vendor selection using AI logic
Provides end-to-end RFQ automation
Enables real-time vendor comparison
Introduces voting-based vendor evaluation
Uses role-based system architecture
💡 Feasibility

Lightweight architecture (React + FastAPI + Firebase)
No heavy infrastructure required
Easily deployable on cloud platforms
Scalable to enterprise ERP systems
Real-world applicable procurement solution

🔧 Future Enhancements

🔐 Firebase Authentication (secure login)
📊 Analytics dashboard with charts
📄 PDF purchase order generation
🔔 Notification system for RFQs
🤖 Machine learning-based vendor prediction
☁️ Cloud deployment (AWS / Render / Vercel)



🤝 Author

📧 Email: gunavathithirumal@gmail.com
🔗 GitHub: https://github.com/Gunavathi-projecthub/AI-Powered-erp.git
