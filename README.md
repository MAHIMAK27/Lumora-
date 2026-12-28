# Lumora — AI Personalized Learning Platform

> **Learn Smarter. Practice Better. Grow Faster.**

Built for the **Sarvam Year-End Hackathon 2026** (Resolution 04 – Learn a New Skill).
Overview
Demo Video

https://drive.google.com/file/d/1IgsKTubZZMf_3aFkOYf0t391xrNzorKD/view?usp=drive_link
An interactive voice-powered learning application built using Sarvam AI. It allows users to explore topics, ask questions, clarify doubts, and interact with the application through natural voice commands.

Features

Voice-based user interaction.

Natural language question answering.

Interactive learning experience.

Sarvam AI voice integration.

User-friendly interface.

Real-time conversational workflow.

Tech Stack


AI Integration: Sarvam AI

Voice Processing: Sarvam AI Voice API

Live Application

https://lumora-pearl-theta.vercel.app

## Architecture

- **Frontend (`frontend/`)**: React + Vite + Tailwind CSS + Lucide icons
- **Backend (`backend/`)**: Python + FastAPI + SQLite + `python-dotenv`
- **AI (planned stages)**: Sarvam 105B (roadmaps, tutoring, quizzes), Saaras (STT), Bulbul (TTS)

## Quick Start

### Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### Backend (scaffold ready for Stage 3)
```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```
Copy `.env.example` to `.env` and add your `SARVAM_API_KEY` before integrating Sarvam APIs.
