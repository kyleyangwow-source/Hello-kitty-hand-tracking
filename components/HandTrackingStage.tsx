import React, { useEffect, useRef, useState, useCallback } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import * as THREE from 'three';
import { AppState, HandLandmarkerResult } from '../types';
import { LoadingSpinner } from './LoadingSpinner';

// --- Configuration ---
const PARTICLE_COUNT = 7000;
// Golden Ratio Scaling:
// Canvas width is 500px.
// At Z=0 (Camera Z=30, FOV=50), the visible width is approx 50 units (16:9 aspect).
// 0.0618 * 500 = 30.9 units.
// 30.9 / 50 = ~61.8% of screen width.
const TEXT_SCALAR = 0.0618; 
const INTERACTION_RADIUS = 2.5;
// Reduced speed and increased friction to prevent jitter
const RETURN_SPEED = 0.05; 
const EXPLOSION_FORCE = 0.5;

export const HandTrackingStage: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  
  const [appState, setAppState] = useState<AppState>(AppState.LOADING_MODEL);
  const [debugInfo, setDebugInfo] = useState<string>("Initializing...");

  // Refs for logic to avoid re-renders
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const requestRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  
  // Three.js Refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const particlesRef = useRef<THREE.Points | null>(null);
  const particleSystemRef = useRef<{
    positions: Float32Array; // Current positions
    velocities: Float32Array;
    targets: Float32Array;   // Target positions (text shape)
    colors: Float32Array;
  } | null>(null);

  // Interaction State
  const currentTextTarget = useRef<string>("HELLO");
  const isFormingShape = useRef<boolean>(false); // NEW: Track if we should form text or float

  // --- Target Generation (Text or Image) ---
  const generateTargets = (content: string, type: 'text' | 'image' = 'text'): Float32Array => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return new Float32Array(PARTICLE_COUNT * 3);

    // Dynamic sizing based on text length to fit screen
    const width = 500;
    const height = 250;
    canvas.width = width;
    canvas.height = height;

    // Clear background (black = no particles)
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    
    if (type === 'text') {
      // Gradient text for better visualization data
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(1, '#ffffff');
      ctx.fillStyle = gradient;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      
      // Adjust font size based on text length to fill the canvas width properly
      const fontSize = content.length > 5 ? 80 : 130;
      ctx.font = `bold ${fontSize}px Inter, sans-serif`;
      ctx.fillText(content, width / 2, height / 2);
    } else if (type === 'image' && content === 'HELLO_KITTY') {
      const cx = width / 2;
      const cy = height / 2;
      const scale = 1.1; // Scale factor

      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Helper to transform coordinates relative to center
      const tx = (x: number) => cx + x * scale;
      const ty = (y: number) => cy + y * scale;

      // --- 1. HEAD SHAPE ---
      // A slightly flattened oval, wider at bottom
      ctx.beginPath();
      // Start top center
      ctx.moveTo(tx(0), ty(-55));
      // Top Right curve
      ctx.bezierCurveTo(tx(50), ty(-55), tx(90), ty(-35), tx(95), ty(10));
      // Bottom Right (Cheek)
      ctx.bezierCurveTo(tx(95), ty(50), tx(60), ty(75), tx(0), ty(75));
      // Bottom Left (Cheek)
      ctx.bezierCurveTo(tx(-60), ty(75), tx(-95), ty(50), tx(-95), ty(10));
      // Top Left curve
      ctx.bezierCurveTo(tx(-95), ty(-35), tx(-50), ty(-55), tx(0), ty(-55));
      ctx.stroke();

      // --- 2. EARS ---
      // Left Ear
      ctx.beginPath();
      ctx.moveTo(tx(-65), ty(-45)); // Base on head
      ctx.quadraticCurveTo(tx(-85), ty(-80), tx(-35), ty(-58)); // Tip to inner
      ctx.stroke();

      // Right Ear
      ctx.beginPath();
      ctx.moveTo(tx(35), ty(-58));
      ctx.quadraticCurveTo(tx(85), ty(-80), tx(65), ty(-45));
      ctx.stroke();

      // --- 3. BOW (On Right Ear - Viewer Perspective) ---
      const bx = tx(60); // Positive X = Right Side
      const by = ty(-50);
      
      // MASKING: Erase the ear line behind the bow first
      // This ensures the bow looks like it's ON TOP of the ear
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      // Masking area covers knot and loops
      ctx.ellipse(bx, by, 22 * scale, 15 * scale, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.restore();

      // Draw Bow Knot (Solid)
      ctx.beginPath();
      ctx.arc(bx, by, 10 * scale, 0, 2 * Math.PI);
      ctx.fill();

      // Draw Bow Loops (Thick Outline)
      ctx.lineWidth = 5;
      // Left Loop
      ctx.beginPath();
      ctx.ellipse(bx - 16 * scale, by + 4 * scale, 14 * scale, 10 * scale, -0.4, 0, 2 * Math.PI);
      ctx.stroke();
      // Right Loop
      ctx.beginPath();
      ctx.ellipse(bx + 16 * scale, by - 4 * scale, 14 * scale, 10 * scale, 0.2, 0, 2 * Math.PI);
      ctx.stroke();

      // --- 4. FACE FEATURES ---
      // Eyes (Solid Vertical Ovals) - Wide set
      ctx.beginPath();
      ctx.ellipse(tx(-40), ty(15), 6 * scale, 9 * scale, 0, 0, 2 * Math.PI);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(tx(40), ty(15), 6 * scale, 9 * scale, 0, 0, 2 * Math.PI);
      ctx.fill();

      // Nose (Solid Horizontal Oval)
      ctx.beginPath();
      ctx.ellipse(tx(0), ty(28), 7 * scale, 5 * scale, 0, 0, 2 * Math.PI);
      ctx.fill();

      // --- 5. WHISKERS (Floating Lines) ---
      ctx.lineWidth = 4;
      const wStartX = 85 * scale;
      const wY = 10 * scale;
      const wGap = 18 * scale;
      const wLen = 25 * scale;

      // Left Whiskers
      for(let i = -1; i <= 1; i++) {
        ctx.beginPath();
        // Start near cheek
        ctx.moveTo(tx(-(wStartX - 10)), ty(wY + i * wGap));
        // Fan out slightly
        ctx.lineTo(tx(-(wStartX + wLen)), ty(wY + i * wGap + i * 5));
        ctx.stroke();
      }

      // Right Whiskers
      for(let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(tx(wStartX - 10), ty(wY + i * wGap));
        ctx.lineTo(tx(wStartX + wLen), ty(wY + i * wGap + i * 5));
        ctx.stroke();
      }
    }

    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const validPixels: {x: number, y: number}[] = [];

    // Scan for pixels
    for (let y = 0; y < height; y += 4) {
      for (let x = 0; x < width; x += 4) {
        const index = (y * width + x) * 4;
        if (data[index] > 128) { // Threshold
          validPixels.push({ x, y });
        }
      }
    }

    const targets = new Float32Array(PARTICLE_COUNT * 3);
    
    // Map pixels to 3D space
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      if (validPixels.length === 0) {
        // Fallback scatter if no text
        targets[i * 3] = (Math.random() - 0.5) * 20;
        targets[i * 3 + 1] = (Math.random() - 0.5) * 10;
        targets[i * 3 + 2] = 0;
        continue;
      }

      // Reuse pixels if we have more particles than pixels
      const pixel = validPixels[i % validPixels.length];
      
      // Center and scale
      // Map 0..width to -aspect..aspect
      // INVERT X because the container is mirrored (scale-x-[-1])
      // If we draw normally, it looks backwards in the mirror.
      // So we invert X here to correct it.
      const x3d = -(pixel.x - width / 2) * TEXT_SCALAR;
      const y3d = -(pixel.y - height / 2) * TEXT_SCALAR; // Invert Y for 3D
      
      // Flat 2D Text: Z is always 0
      const z3d = 0;

      targets[i * 3] = x3d;
      targets[i * 3 + 1] = y3d;
      targets[i * 3 + 2] = z3d; 
    }

    return targets;
  };

  // --- Three.js Initialization ---
  const initThreeJS = useCallback(() => {
    if (!mountRef.current) return;

    // Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 30; // Move back to see everything
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    mountRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Particles
    const geometry = new THREE.BufferGeometry();
    const initialPositions = new Float32Array(PARTICLE_COUNT * 3);
    const initialVelocities = new Float32Array(PARTICLE_COUNT * 3);
    const initialTargets = generateTargets("HELLO");
    const colors = new Float32Array(PARTICLE_COUNT * 3);

    // All Blue Color Palette
    const color1 = new THREE.Color(0x0055FF); // Electric Blue
    const color2 = new THREE.Color(0x00FFFF); // Cyan

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      // Init in 2D Plane (Z=0)
      initialPositions[i * 3] = (Math.random() - 0.5) * 50;
      initialPositions[i * 3 + 1] = (Math.random() - 0.5) * 30;
      initialPositions[i * 3 + 2] = 0; // Locked to Z=0
      
      // All Blue Gradient
      const mixedColor = color1.clone().lerp(color2, Math.random());
      colors[i * 3] = mixedColor.r;
      colors[i * 3 + 1] = mixedColor.g;
      colors[i * 3 + 2] = mixedColor.b;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(initialPositions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.30, 
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthTest: false, // Disable depth test for transparent glow effect
      transparent: true,
      opacity: 0.9
    });

    const particles = new THREE.Points(geometry, material);
    scene.add(particles);
    particlesRef.current = particles;

    particleSystemRef.current = {
      positions: initialPositions,
      velocities: initialVelocities,
      targets: initialTargets,
      colors: colors
    };

    // Handle Resize
    const handleResize = () => {
      if (cameraRef.current && rendererRef.current) {
        cameraRef.current.aspect = window.innerWidth / window.innerHeight;
        cameraRef.current.updateProjectionMatrix();
        rendererRef.current.setSize(window.innerWidth, window.innerHeight);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (mountRef.current && rendererRef.current) {
        mountRef.current.removeChild(rendererRef.current.domElement);
      }
    };
  }, []);

  // --- Physics Loop ---
  const updateParticles = () => {
    const sys = particleSystemRef.current;
    const geom = particlesRef.current?.geometry;
    const camera = cameraRef.current;
    
    if (!sys || !geom || !camera) return;

    const positions = geom.attributes.position.array as Float32Array;
    const time = performance.now() * 0.001; // Current time in seconds for sine waves
    const isForming = isFormingShape.current;

    // Calculate Screen Bounds for 90% constraint
    const fovRad = (camera.fov * Math.PI) / 180;
    // visible height at z=0 (camera is at z=30)
    const viewHeight = 2 * Math.tan(fovRad / 2) * camera.position.z;
    const viewWidth = viewHeight * camera.aspect;
    
    // Limits for particle movement (90% of screen)
    const boundX = (viewWidth * 0.90) / 2;
    const boundY = (viewHeight * 0.90) / 2;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const ix = i * 3;
      const iy = i * 3 + 1;
      const iz = i * 3 + 2;

      let px = positions[ix];
      let py = positions[iy];
      // Z is locked to 0
      const pz = 0;

      let vx = sys.velocities[ix];
      let vy = sys.velocities[iy];
      // Z velocity is locked to 0

      const tx = sys.targets[ix];
      const ty = sys.targets[iy];
      // Z target is 0
      
      // --- 1. Base Movement (Target or Float) ---
      if (isForming) {
        // FORMING MODE: Pull to text target
        let targetFactor = RETURN_SPEED;
        
        // Standard home force
        vx += (tx - px) * targetFactor;
        vy += (ty - py) * targetFactor;
      } else {
        // FLOATING MODE: Organic 2D Drift
        const noiseScale = 0.05;
        const floatSpeed = 0.015;
        
        // Sine wave drift based on position and time
        // Use PY for X-noise
        vx += Math.sin(py * noiseScale + time) * floatSpeed;
        // Use PX for Y-noise (since PZ is 0, we can't use it for diverse seeding)
        vy += Math.cos(px * noiseScale + time * 0.8) * floatSpeed;
      }

      // --- 2. Damping ---
      // Increased damping (lower multiplier) to reduce jitter when forming text
      const damping = isForming ? 0.85 : 0.98; 
      
      vx *= damping;
      vy *= damping;

      // --- 3. Apply & Constrain ---
      px += vx;
      py += vy;

      // Boundary Checks (Bounce off 90% screen limits)
      if (px > boundX) { px = boundX; vx *= -0.8; }
      if (px < -boundX) { px = -boundX; vx *= -0.8; }
      if (py > boundY) { py = boundY; vy *= -0.8; }
      if (py < -boundY) { py = -boundY; vy *= -0.8; }
      
      positions[ix] = px;
      positions[iy] = py;
      positions[iz] = 0; // Force Z to 0

      sys.velocities[ix] = vx;
      sys.velocities[iy] = vy;
      sys.velocities[iz] = 0; // Force Z velocity to 0
    }

    geom.attributes.position.needsUpdate = true;
  };

  // --- MediaPipe Setup ---
  const initializeMediaPipe = useCallback(async () => {
    try {
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm"
      );
      
      handLandmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
          delegate: "GPU"
        },
        runningMode: "VIDEO",
        numHands: 2
      });

      setAppState(AppState.WAITING_FOR_CAMERA);
    } catch (error) {
      console.error("Error initializing MediaPipe:", error);
      setAppState(AppState.ERROR);
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (!videoRef.current) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user"
        }
      });
      
      videoRef.current.srcObject = stream;
      videoRef.current.addEventListener('loadeddata', () => {
        setAppState(AppState.TRACKING);
        processVideo();
      });
    } catch (error) {
      console.error("Error accessing camera:", error);
      setAppState(AppState.ERROR);
    }
  }, []);

  // --- Hand Logic Processing ---
  const processHands = (result: HandLandmarkerResult) => {
    // MediaPipe Hand Detection
    // Both hands can now control the text.
    // We count fingers on ALL detected hands and use the highest count found.

    let highestFingerCount = 0;
    let anyHandDetected = result.landmarks.length > 0;

    if (anyHandDetected) {
      result.landmarks.forEach((landmarks) => {
        const isFingerUp = (tipIdx: number, pipIdx: number) => {
            return landmarks[tipIdx].y < landmarks[pipIdx].y;
        };

        const indexUp = isFingerUp(8, 6);
        const middleUp = isFingerUp(12, 10);
        const ringUp = isFingerUp(16, 14);
        const pinkyUp = isFingerUp(20, 18);

        let count = 0;
        if (indexUp) count++;
        if (middleUp) count++;
        if (ringUp) count++;
        if (pinkyUp) count++;

        if (count > highestFingerCount) {
          highestFingerCount = count;
        }
      });
    }

    // Determine text based on global max count
    let newContent = "";
    let newType: 'text' | 'image' = 'text';
    let foundGesture = false;

    if (highestFingerCount === 1) { 
      newContent = "HELLO"; 
      foundGesture = true; 
    }
    else if (highestFingerCount === 2) { 
      newContent = "JOY"; 
      foundGesture = true; 
    }
    else if (highestFingerCount === 3) { 
      newContent = "I LOVE YOU"; 
      foundGesture = true; 
    }
    else if (highestFingerCount >= 4) { 
      newContent = "HELLO_KITTY"; 
      newType = 'image';
      foundGesture = true; 
    }

    // Update State
    if (foundGesture) {
       isFormingShape.current = true;
       // Only regenerate if content changes to avoid flickering
       if (newContent && newContent !== currentTextTarget.current) {
           currentTextTarget.current = newContent;
           // Update particle targets
           if (particleSystemRef.current) {
               particleSystemRef.current.targets = generateTargets(newContent, newType);
           }
       }
       setDebugInfo(`Status: Forming "${newContent}" (${highestFingerCount} fingers)`);
    } else {
       isFormingShape.current = false;
       setDebugInfo(anyHandDetected 
         ? `Status: Floating (Gesture: ${highestFingerCount} fingers)`
         : `Status: Floating (No hands detected)`
       );
    }
  };

  const processVideo = () => {
    const video = videoRef.current;
    const handLandmarker = handLandmarkerRef.current;

    if (!video || !handLandmarker) return;

    if (video.videoWidth > 0 && video.videoHeight > 0) {
      // Run detection
      const startTimeMs = performance.now();
      if (lastVideoTimeRef.current !== video.currentTime) {
        lastVideoTimeRef.current = video.currentTime;
        const result = handLandmarker.detectForVideo(video, startTimeMs);
        processHands(result as unknown as HandLandmarkerResult);
      }
      
      // Update Physics
      updateParticles();
      
      // Render Three.js
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    }

    requestRef.current = requestAnimationFrame(processVideo);
  };

  // --- Effects ---
  useEffect(() => {
    // Init MediaPipe
    initializeMediaPipe();
    
    // Init Three.js
    const cleanupThree = initThreeJS();

    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      if (cleanupThree) cleanupThree();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (appState === AppState.WAITING_FOR_CAMERA) {
      startCamera();
    }
  }, [appState, startCamera]);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden flex flex-col items-center justify-center">
      {/* Loading States */}
      {appState === AppState.LOADING_MODEL && (
        <LoadingSpinner message="Loading Vision & Particles..." />
      )}
      {appState === AppState.WAITING_FOR_CAMERA && (
        <LoadingSpinner message="Accessing Camera..." />
      )}
      {appState === AppState.ERROR && (
        <div className="text-red-400 text-center px-4">
          <p className="text-2xl font-bold mb-2">Initialization Failed</p>
          <p>Please allow camera access and refresh the page.</p>
        </div>
      )}

      {/* Main Stage */}
      <div className={`relative w-full h-full ${appState === AppState.TRACKING ? 'opacity-100' : 'opacity-0'} transition-opacity duration-700`}>
        {/* Layer 1: Video Feed */}
        <video
          ref={videoRef}
          className="absolute top-0 left-0 w-full h-full object-cover transform scale-x-[-1]" 
          autoPlay
          playsInline
          muted
        />
        
        {/* Layer 2: Three.js Particles (Mounted here) */}
        <div ref={mountRef} className="absolute top-0 left-0 w-full h-full pointer-events-none transform scale-x-[-1]" />
        
        {/* Layer 3: Removed UI Overlay for clean look */}
      </div>
    </div>
  );
};
