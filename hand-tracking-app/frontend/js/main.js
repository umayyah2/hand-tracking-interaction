let scene, camera, renderer, mesh;
let socket, isConnected = false;

const statusSpan = document.getElementById('status');
const connectBtn = document.getElementById('connect-btn');
const pinchSpan = document.getElementById('pinch');
const pointingSpan = document.getElementById('pointing');
const openhandSpan = document.getElementById('openhand');
const cameraFeed = document.getElementById('camera-feed');
const slider = document.getElementById('slider');
const sliderValue = document.getElementById('slider-value');

// Smoothing variables
let currentScale = 1.0;
let targetScale = 1.0;
let currentColor = 0xffffff;
let targetColor = 0xffffff;

// Rotation variables
let targetRotationY = 0;
let currentRotationY = 0;
let lastWristX = 0;
let isSwiping = false;
let swipeSpeed = 0;

// Shape tracking - three shapes
let currentShape = 'cube';
let lockedShape = 'cube';
let lastGestureTime = 0;
const GESTURE_COOLDOWN = 1000; // 1 second cooldown

// Cube position - FIXED in place
const MESH_POSITION = { x: 0, y: 0.5, z: 0 };

// Smoothing factor
const SMOOTHING = 0.15;

// Color mapping for finger counts
const fingerColors = {
    0: 0xffffff,      // Fist -> white
    1: 0xffffff,      // 1 finger -> white
    2: 0xbcbae8,      // 2 fingers (peace) -> lavender
    3: 0xb7e7aa,      // 3 fingers -> mint green
    4: 0xc9eadb,      // 4 fingers -> seafoam
    5: 0xffffff       // 5 fingers (open hand) -> white
};

// Function to create different shapes
function createShape(shapeType, color) {
    let geometry;
    let material = new THREE.MeshStandardMaterial({ 
        color: color,
        emissive: 0x333333,
        roughness: 0.4,
        metalness: 0.1
    });
    
    switch(shapeType) {
        case 'cube':
            geometry = new THREE.BoxGeometry(1, 1, 1);
            break;
        case 'sphere':
            geometry = new THREE.SphereGeometry(0.7, 32, 32);
            break;
        case 'torus':
            geometry = new THREE.TorusGeometry(0.6, 0.2, 16, 64);
            break;
        default:
            geometry = new THREE.BoxGeometry(1, 1, 1);
    }
    
    const newMesh = new THREE.Mesh(geometry, material);
    newMesh.castShadow = true;
    newMesh.receiveShadow = true;
    newMesh.position.set(MESH_POSITION.x, MESH_POSITION.y, MESH_POSITION.z);
    
    // Add wireframe for cube only
    if (shapeType === 'cube') {
        const edges = new THREE.EdgesGeometry(geometry);
        const wireframe = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x333333, opacity: 0.2, transparent: true }));
        newMesh.add(wireframe);
    }
    
    return newMesh;
}

// Initialize the 3D scene
function initScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd1b193);
    
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 2, 8);
    camera.lookAt(0, 0, 0);
    
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('canvas-container').appendChild(renderer.domElement);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404040);
    scene.add(ambientLight);
    
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(2, 5, 5);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.width = 1024;
    mainLight.shadow.mapSize.height = 1024;
    mainLight.shadow.camera.near = 0.5;
    mainLight.shadow.camera.far = 15;
    mainLight.shadow.camera.left = -5;
    mainLight.shadow.camera.right = 5;
    mainLight.shadow.camera.top = 5;
    mainLight.shadow.camera.bottom = -5;
    scene.add(mainLight);
    
    const fillLight = new THREE.PointLight(0x446688, 0.3);
    fillLight.position.set(-2, 1, 3);
    scene.add(fillLight);
    
    // Create initial shape (cube)
    mesh = createShape('cube', 0xffffff);
    scene.add(mesh);
    
    // Create a fixed grid
    const grid = new THREE.GridHelper(10, 20, 0x1f1f1f, 0x1f1f1f);
    grid.position.y = 0;
    scene.add(grid);
    
    // Add a simple ground plane
    const planeGeometry = new THREE.PlaneGeometry(10, 10);
    const planeMaterial = new THREE.ShadowMaterial({ opacity: 0.2 });
    const plane = new THREE.Mesh(planeGeometry, planeMaterial);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = 0;
    plane.receiveShadow = true;
    scene.add(plane);
    
    // Start animation
    animate();
}

// Function to count extended fingers
function countFingers(landmarks) {
    if (!landmarks || landmarks.length < 21) return 0;
    
    let count = 0;
    
    const thumbTip = landmarks[4];
    const thumbIp = landmarks[3];
    const indexTip = landmarks[8];
    const indexMcp = landmarks[5];
    const middleTip = landmarks[12];
    const middleMcp = landmarks[9];
    const ringTip = landmarks[16];
    const ringMcp = landmarks[13];
    const pinkyTip = landmarks[20];
    const pinkyMcp = landmarks[17];
    
    // Thumb detection
    if (thumbTip.x > thumbIp.x + 15 || thumbTip.x < thumbIp.x - 15) {
        count++;
    }
    
    // Index finger
    if (indexTip.y < indexMcp.y - 25) {
        count++;
    }
    
    // Middle finger
    if (middleTip.y < middleMcp.y - 25) {
        count++;
    }
    
    // Ring finger
    if (ringTip.y < ringMcp.y - 25) {
        count++;
    }
    
    // Pinky finger
    if (pinkyTip.y < pinkyMcp.y - 25) {
        count++;
    }
    
    return count;
}

// Determine shape based on gesture - THREE SHAPES
function getShapeFromGesture(fingerCount, gestures) {
    // Priority: fist, peace, open hand
    if (fingerCount === 0) {
        return 'cube';        // Fist = cube
    } else if (fingerCount === 2) {
        return 'sphere';      // Peace sign = sphere
    } else if (fingerCount >= 4) {
        return 'torus';       // Open hand = torus
    }
    
    return lockedShape; // Keep current shape for other gestures
}

// Animation loop
function animate() {
    requestAnimationFrame(animate);
    
    if (mesh) {
        // Keep mesh at FIXED position
        mesh.position.set(MESH_POSITION.x, MESH_POSITION.y, MESH_POSITION.z);
        
        // Smooth rotation
        currentRotationY += (targetRotationY - currentRotationY) * SMOOTHING;
        mesh.rotation.y = currentRotationY;
        
        // Smooth scaling
        currentScale += (targetScale - currentScale) * SMOOTHING;
        mesh.scale.set(currentScale, currentScale, currentScale);
        
        // Smooth color transition
        if (currentColor !== targetColor) {
            const currentR = (currentColor >> 16) & 255;
            const currentG = (currentColor >> 8) & 255;
            const currentB = currentColor & 255;
            
            const targetR = (targetColor >> 16) & 255;
            const targetG = (targetColor >> 8) & 255;
            const targetB = targetColor & 255;
            
            const newR = Math.round(currentR + (targetR - currentR) * SMOOTHING);
            const newG = Math.round(currentG + (targetG - currentG) * SMOOTHING);
            const newB = Math.round(currentB + (targetB - currentB) * SMOOTHING);
            
            currentColor = (newR << 16) | (newG << 8) | newB;
            mesh.material.color.setHex(currentColor);
        }
        
        // Check if we need to change shape
        if (currentShape !== lockedShape) {
            // Create new shape with current color
            const oldPosition = mesh.position.clone();
            const oldRotation = mesh.rotation.clone();
            const oldScale = mesh.scale.clone();
            
            scene.remove(mesh);
            mesh = createShape(lockedShape, currentColor);
            mesh.position.copy(oldPosition);
            mesh.rotation.copy(oldRotation);
            mesh.scale.copy(oldScale);
            scene.add(mesh);
            
            currentShape = lockedShape;
            console.log(`Shape locked to: ${lockedShape}`);
        }
        
        // Apply some idle rotation
        if (!isSwiping && Math.abs(swipeSpeed) < 0.01) {
            targetRotationY += 0.002;
        }
    }
    
    renderer.render(scene, camera);
}

// WebSocket connection
function connect() {
    if (isConnected) {
        socket.close();
        return;
    }
    
    statusSpan.textContent = 'Connecting...';
    connectBtn.disabled = true;
    
    socket = new WebSocket('ws://localhost:8000/ws');
    
    socket.onopen = () => {
        console.log('WebSocket connected');
        isConnected = true;
        statusSpan.textContent = 'Connected';
        statusSpan.classList.add('connected');
        connectBtn.textContent = 'Disconnect';
        connectBtn.disabled = false;
    };
    
    socket.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            
            if (data.type === 'hand_data') {
                // Update camera feed
                if (data.frame) {
                    cameraFeed.src = 'data:image/jpeg;base64,' + data.frame;
                }
                
                // Process hand data
                if (data.data && data.data.num_hands > 0 && data.data.hands.length > 0) {
                    const hand = data.data.hands[0];
                    const landmarks = hand.landmarks;
                    const gestures = hand.gestures;
                    
                    // Update gesture display
                    pinchSpan.textContent = gestures.pinch === 1 ? 'Yes' : 'No';
                    pinchSpan.className = gestures.pinch === 1 ? 'active' : '';
                    
                    pointingSpan.textContent = gestures.pointing === 1 ? 'Yes' : 'No';
                    pointingSpan.className = gestures.pointing === 1 ? 'active' : '';
                    
                    openhandSpan.textContent = gestures.open_hand === 1 ? 'Yes' : 'No';
                    openhandSpan.className = gestures.open_hand === 1 ? 'active' : '';
                    
                    if (landmarks && landmarks.length >= 21) {
                        // Use wrist for swipe detection
                        const wrist = landmarks[0];
                        
                        // SWIPE DETECTION
                        if (lastWristX !== 0) {
                            const deltaX = wrist.x - lastWristX;
                            
                            if (Math.abs(deltaX) > 5) {
                                isSwiping = true;
                                swipeSpeed = deltaX * 0.02;
                                targetRotationY += swipeSpeed;
                                
                                setTimeout(() => {
                                    isSwiping = false;
                                }, 200);
                            }
                        }
                        
                        lastWristX = wrist.x;
                        
                        // COUNT FINGERS
                        const fingerCount = countFingers(landmarks);
                        
                        // Set color based on finger count
                        const countForColor = Math.min(fingerCount, 5);
                        targetColor = fingerColors[countForColor] || 0xffffff;
                        
                        // SHAPE LOCKING
                        const now = Date.now();
                        const potentialShape = getShapeFromGesture(fingerCount, gestures);
                        
                        // If the potential shape is different from current locked shape
                        // AND we're past the cooldown period
                        if (potentialShape !== lockedShape && now - lastGestureTime > GESTURE_COOLDOWN) {
                            // Require the gesture to be held for a short time
                            if (!window.pendingShape) {
                                window.pendingShape = potentialShape;
                                window.pendingShapeTime = now;
                            } else if (window.pendingShape === potentialShape && now - window.pendingShapeTime > 300) {
                                // Gesture held for 300ms - lock it!
                                lockedShape = potentialShape;
                                lastGestureTime = now;
                                window.pendingShape = null;
                                console.log(`Shape locked to: ${lockedShape}`);
                            }
                        } else {
                            // Reset pending shape if gesture changed
                            window.pendingShape = null;
                        }
                        
                        // Use pinch for size control
                        const indexTip = landmarks[8];
                        const thumbTip = landmarks[4];
                        
                        const dx = thumbTip.x - indexTip.x;
                        const dy = thumbTip.y - indexTip.y;
                        const pinchDistance = Math.sqrt(dx*dx + dy*dy);
                        
                        const minDist = 20;
                        const maxDist = 200;
                        const minScale = 0.3;
                        const maxScale = 2.5;
                        
                        const clamped = Math.min(maxDist, Math.max(minDist, pinchDistance));
                        const ratio = (clamped - minDist) / (maxDist - minDist);
                        targetScale = minScale + (maxScale - minScale) * ratio;
                        
                        // Update slider
                        if (slider) {
                            const sliderVal = Math.round(ratio * 100);
                            slider.value = sliderVal;
                            sliderValue.textContent = sliderVal;
                        }
                    }
                } else {
                    // No hands - reset pending shape
                    window.pendingShape = null;
                }
            }
        } catch (e) {
            console.error('Error parsing message:', e);
        }
    };
    
    socket.onclose = () => {
        console.log('WebSocket disconnected');
        isConnected = false;
        statusSpan.textContent = 'Disconnected';
        statusSpan.classList.remove('connected');
        connectBtn.textContent = 'Connect';
        connectBtn.disabled = false;
        
        // Reset
        lastWristX = 0;
        targetRotationY = 0;
        targetScale = 1.0;
        targetColor = 0xffffff;
        lockedShape = 'cube';
        window.pendingShape = null;
    };
    
    socket.onerror = (error) => {
        console.error('WebSocket error:', error);
        statusSpan.textContent = 'Error';
        connectBtn.textContent = 'Connect';
        connectBtn.disabled = false;
    };
}

// Initialize scene when page loads
window.addEventListener('load', initScene);

// Handle window resize
window.addEventListener('resize', () => {
    if (camera && renderer) {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    }
});

// Make connect function globally available
window.connect = connect;