import cv2
import asyncio
import base64
from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
from hand_tracker import HandTracker

app = FastAPI()

# Allow connections from any origin
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class HandTrackingServer:
    def __init__(self):
        self.tracker = HandTracker()
        self.camera = None
        
    def start_camera(self):
        if self.camera is None:
            self.camera = cv2.VideoCapture(0)
            self.camera.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
            self.camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
            print("Camera started")
    
    async def stream_data(self, websocket: WebSocket):
        self.start_camera()
        
        while True:
            try:
                ret, frame = self.camera.read()
                if not ret:
                    print("Failed to grab frame")
                    await asyncio.sleep(0.03)
                    continue
                
                hand_data, annotated_frame = self.tracker.process_frame(frame)
                
                # Encode frame to JPEG then to base64
                _, buffer = cv2.imencode('.jpg', annotated_frame)
                frame_base64 = base64.b64encode(buffer).decode('utf-8')
                
                # Send data to client
                await websocket.send_json({
                    'type': 'hand_data',
                    'data': hand_data,
                    'frame': frame_base64
                })
                
                await asyncio.sleep(0.03)  # ~30 FPS
                
            except Exception as e:
                print(f"Error in stream_data: {e}")
                break

# Create global instance
tracking_server = HandTrackingServer()

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Client connected to WebSocket")
    
    try:
        # Start streaming data
        await tracking_server.stream_data(websocket)
    except Exception as e:
        print(f"WebSocket error: {e}")
    finally:
        print("Client disconnected")
        # Clean up camera if this was the last connection
        if tracking_server.camera:
            tracking_server.camera.release()
            tracking_server.camera = None
            print("Camera released")

@app.get("/")
async def root():
    return {
        "message": "Hand Tracking Server is running",
        "status": "active",
        "websocket_endpoint": "ws://localhost:8000/ws"
    }

@app.get("/health")
async def health():
    return {
        "status": "healthy",
        "camera": tracking_server.camera is not None
    }

if __name__ == "__main__":
    print("Starting Hand Tracking Server...")
    print("Connect to WebSocket at: ws://localhost:8000/ws")
    print("Open browser to: http://localhost:8000 for API info")
    uvicorn.run(app, host="0.0.0.0", port=8000)