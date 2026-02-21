# Hand Tracking Interactive 3D
<img width="1917" height="910" alt="app-preview" src="https://github.com/user-attachments/assets/415c8410-ffb0-4f4a-bfb1-99e9b578154d" />

A real-time hand tracking web application that lets you control 3D shapes with gestures!

![App Preview](images/app-preview.png)

## ✨ Features
- Control a 3D cube with your hand movements
- Pinch to resize
- Swipe to rotate
- Change shapes with gestures:
  - Fist → Cube
  - Peace Sign → Sphere
  - Open Hand → Torus (donut)

## 🎮 How to Use
1. Connect your webcam
2. Make gestures to control the 3D shape
3. Hold gestures to lock shapes in place

## 🛠️ Built With
- Python + MediaPipe for hand tracking
- Three.js for 3D graphics
- FastAPI for WebSocket communication

## 🚀 Run It Yourself
1. Clone this repository
2. Install requirements: `pip install -r requirements.txt`
3. Run backend: `python backend/main.py`
4. Run frontend: `python -m http.server 8080`
5. Open browser to `http://localhost:8080`

## 🎨 Credits
Created with ❤️ by Umayyah Noor.
