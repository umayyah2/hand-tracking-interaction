import cv2
import mediapipe as mp
import numpy as np
import os
import warnings
warnings.filterwarnings('ignore')

class HandTracker:
    def __init__(self):
        print("Initializing HandTracker...")
        try:
            # For newer MediaPipe versions
            self.mp = mp
            # Initialize hand tracking using the tasks API
            from mediapipe.tasks import python
            from mediapipe.tasks.python import vision
            
            # Path to the model file
            model_path = os.path.join(os.path.dirname(__file__), 'hand_landmarker.task')
            print(f"Looking for model at: {model_path}")
            
            # Check if model exists
            if not os.path.exists(model_path):
                print(f"ERROR: Hand landmark model not found at {model_path}")
                raise FileNotFoundError(f"Hand landmark model not found. Please download it.")
            
            print("Model found, configuring options...")
            
            # Configure the hand landmarker with the model file
            options = vision.HandLandmarkerOptions(
                base_options=python.BaseOptions(model_asset_path=model_path),
                num_hands=2,
                min_hand_detection_confidence=0.5,
                min_hand_presence_confidence=0.5,
                min_tracking_confidence=0.5,
                running_mode=vision.RunningMode.IMAGE
            )
            
            print("Creating hand landmarker...")
            # Create the hand landmarker
            self.landmarker = vision.HandLandmarker.create_from_options(options)
            print("HandTracker initialized successfully!")
            
        except Exception as e:
            print(f"ERROR initializing HandTracker: {e}")
            raise
        
    def process_frame(self, frame):
        try:
            # Convert BGR to RGB
            frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            
            # Convert to mediapipe Image
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=frame_rgb)
            
            # Detect hand landmarks
            detection_result = self.landmarker.detect(mp_image)
            
            hand_data = {
                'num_hands': 0,
                'hands': []
            }
            
            annotated_frame = frame.copy()
            
            if detection_result.hand_landmarks:
                hand_data['num_hands'] = len(detection_result.hand_landmarks)
                
                for idx, hand_landmarks in enumerate(detection_result.hand_landmarks):
                    landmarks = []
                    h, w, _ = frame.shape
                    
                    for landmark in hand_landmarks:
                        x = int(landmark.x * w)
                        y = int(landmark.y * h)
                        z = float(landmark.z) if hasattr(landmark, 'z') else 0.0  # Convert to float
                        landmarks.append({'x': x, 'y': y, 'z': z})
                    
                    # Simple gesture detection
                    gestures = {
                        'pinch': 0,  # Use 0/1 instead of False/True
                        'pointing': 0,
                        'open_hand': 0
                    }
                    
                    if len(landmarks) >= 21:
                        thumb_tip = landmarks[4]
                        index_tip = landmarks[8]
                        index_mcp = landmarks[5]
                        middle_tip = landmarks[12]
                        ring_tip = landmarks[16]
                        pinky_tip = landmarks[20]
                        
                        # Pinch detection
                        distance = np.sqrt(
                            (thumb_tip['x'] - index_tip['x'])**2 + 
                            (thumb_tip['y'] - index_tip['y'])**2
                        )
                        gestures['pinch'] = 1 if distance < 40 else 0
                        
                        # Pointing detection (index up, others down)
                        index_up = index_tip['y'] < index_mcp['y'] - 20
                        others_down = (middle_tip['y'] > index_mcp['y'] and 
                                      ring_tip['y'] > index_mcp['y'] and 
                                      pinky_tip['y'] > index_mcp['y'])
                        gestures['pointing'] = 1 if (index_up and others_down) else 0
                        
                        # Open hand detection
                        fingers_up = 0
                        if index_tip['y'] < index_mcp['y'] - 20: fingers_up += 1
                        if middle_tip['y'] < index_mcp['y'] - 20: fingers_up += 1
                        if ring_tip['y'] < index_mcp['y'] - 20: fingers_up += 1
                        if pinky_tip['y'] < index_mcp['y'] - 20: fingers_up += 1
                        
                        gestures['open_hand'] = 1 if fingers_up >= 3 else 0
                    
                    hand_data['hands'].append({
                        'id': idx,
                        'landmarks': landmarks,
                        'gestures': gestures
                    })
                    
                    # Draw landmarks
                    for i, landmark in enumerate(hand_landmarks):
                        x = int(landmark.x * w)
                        y = int(landmark.y * h)
                        cv2.circle(annotated_frame, (x, y), 5, (0, 255, 0), -1)
                        
                    # Draw connections
                    connections = [(0,1), (1,2), (2,3), (3,4), (0,5), (5,6), (6,7), (7,8), 
                                  (0,9), (9,10), (10,11), (11,12), (0,13), (13,14), (14,15), 
                                  (15,16), (0,17), (17,18), (18,19), (19,20)]
                    
                    for connection in connections:
                        if connection[0] < len(hand_landmarks) and connection[1] < len(hand_landmarks):
                            x1 = int(hand_landmarks[connection[0]].x * w)
                            y1 = int(hand_landmarks[connection[0]].y * h)
                            x2 = int(hand_landmarks[connection[1]].x * w)
                            y2 = int(hand_landmarks[connection[1]].y * h)
                            cv2.line(annotated_frame, (x1, y1), (x2, y2), (0, 255, 0), 2)
            
            return hand_data, annotated_frame
            
        except Exception as e:
            print(f"Error in process_frame: {e}")
            return {'num_hands': 0, 'hands': []}, frame
    
    def __del__(self):
        if hasattr(self, 'landmarker'):
            self.landmarker.close()