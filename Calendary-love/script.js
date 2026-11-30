// Configuración de Three.js
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
const container = document.getElementById('canvas-container');

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 1);
container.appendChild(renderer.domElement);

camera.position.z = 8;

// Configurar audio de YouTube
let youtubePlayer = null;
let isYoutubeReady = false;

// Cargar API de YouTube
const tag = document.createElement('script');
tag.src = 'https://www.youtube.com/iframe_api';
const firstScriptTag = document.getElementsByTagName('script')[0];
firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

// URL del video de YouTube
// Para obtener el ID: ve a YouTube, abre el video y copia el ID de la URL
// Ejemplo: https://www.youtube.com/watch?v=dQw4w9WgXcQ -> el ID es "dQw4w9WgXcQ"
const YOUTUBE_VIDEO_ID = 'a6a7onSMzzg'; // Tu video de YouTube


// Esta función se llama automáticamente cuando la API de YouTube está lista
window.onYouTubeIframeAPIReady = function() {
    isYoutubeReady = true;
};

// Cargar textura de la Tierra
const textureLoader = new THREE.TextureLoader();
const earthTexture = textureLoader.load('assets/earth.jpg');

// Crear esfera 3D con textura de la Tierra
const geometry = new THREE.SphereGeometry(1.5, 64, 64);
const earthMaterial = new THREE.MeshPhongMaterial({
    map: earthTexture,
    emissive: new THREE.Color(0x001122), // Emisión sutil azulada
    shininess: 50
});

const planet = new THREE.Mesh(geometry, earthMaterial);
scene.add(planet);

// Sistema de partículas para lluvia de estrellas
const starCount = 200;
const starGeometry = new THREE.BufferGeometry();
const starPositions = new Float32Array(starCount * 3);
const starVelocities = new Float32Array(starCount);

for (let i = 0; i < starCount; i++) {
    starPositions[i * 3] = (Math.random() - 0.5) * 20; // x
    starPositions[i * 3 + 1] = Math.random() * 20 + 5; // y (empezar arriba)
    starPositions[i * 3 + 2] = (Math.random() - 0.5) * 20; // z
    starVelocities[i] = Math.random() * 0.02 + 0.01; // velocidad de caída
}

starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));

const starMaterial = new THREE.PointsMaterial({
    color: 0xFFFFFF,
    size: 0.05,
    transparent: true,
    opacity: 0.8
});

const stars = new THREE.Points(starGeometry, starMaterial);
scene.add(stars);

// Agregar luz para que se vea el material
const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(ambientLight);

const pointLight = new THREE.PointLight(0xFFD700, 1, 100);
pointLight.position.set(5, 5, 5);
scene.add(pointLight);

// Elemento de entrada de fecha
const dateInput = document.getElementById('dateInput');
const dateDisplay = document.getElementById('dateDisplay');

// Formatear fecha para mostrar
function formatDate(dateString) {
    const date = new Date(dateString + 'T00:00:00');
    const options = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' };
    return date.toLocaleDateString('es-ES', options);
}

// Actualizar texto de fecha
dateInput.addEventListener('change', function() {
    const formattedDate = formatDate(this.value);
    // Verificar si es la fecha especial
    if (this.value === '2025-05-03') {
        dateDisplay.textContent = `En un planeta con 8 billones de habitantes nos encontramos y nos elegimos el ${formattedDate}. Nuestro amor es único en todo el universo`;
        createBoton();
    }
    

});
// Crear botón para viajar por la aventura
function createBoton(){
    const travelButton = document.createElement('button');
    travelButton.textContent = 'Vamos a viajar por nuestra aventura';
    travelButton.style.position = 'absolute';
    travelButton.style.bottom = '20px';
    travelButton.style.left = '50%';
    travelButton.style.transform = 'translateX(-50%)';
    travelButton.style.padding = '10px 20px';
    travelButton.style.fontSize = '16px';
    travelButton.style.backgroundColor = '#FFD700';
    travelButton.style.color = '#000';
    travelButton.style.border = 'none';
    travelButton.style.borderRadius = '5px';
    travelButton.style.cursor = 'pointer';
    travelButton.style.zIndex = '10';
    travelButton.style.boxShadow = '0 0 20px rgba(255, 215, 0, 0.5)';

// Agregar evento al botón
travelButton.addEventListener('click', () => {
    // Esconder el botón y los elementos de fecha
    travelButton.style.display = 'none';
    dateInput.style.display = 'none';
    dateDisplay.style.display = 'none';
    
    // Iniciar viaje hacia el planeta
    startJourney();
});

// Agregar botón al contenedor
document.body.appendChild(travelButton);
}

// Función para crear el botón de música
function createMusicButton() {
    // Crear contenedor para el reproductor de YouTube (oculto)
    const playerContainer = document.createElement('div');
    playerContainer.id = 'youtube-player';
    playerContainer.style.position = 'absolute';
    playerContainer.style.top = '-9999px';
    playerContainer.style.left = '-9999px';
    document.body.appendChild(playerContainer);
    
    // Inicializar el reproductor de YouTube
    if (isYoutubeReady) {
        youtubePlayer = new YT.Player('youtube-player', {
            height: '1',
            width: '1',
            videoId: YOUTUBE_VIDEO_ID,
            playerVars: {
                autoplay: 0,
                loop: 1,
                playlist: YOUTUBE_VIDEO_ID
            }
        });
    }
    
    const musicButton = document.createElement('button');
    musicButton.innerHTML = '🎵';
    musicButton.style.position = 'absolute';
    musicButton.style.top = '20px';
    musicButton.style.left = '20px';
    musicButton.style.width = '50px';
    musicButton.style.height = '50px';
    musicButton.style.borderRadius = '50%';
    musicButton.style.backgroundColor = 'rgba(255, 215, 0, 0.9)';
    musicButton.style.color = '#000';
    musicButton.style.border = '2px solid #FFA500';
    musicButton.style.fontSize = '24px';
    musicButton.style.cursor = 'pointer';
    musicButton.style.zIndex = '10';
    musicButton.style.boxShadow = '0 0 20px rgba(255, 215, 0, 0.5)';
    musicButton.style.transition = 'all 0.3s ease';
    
    musicButton.addEventListener('mouseover', () => {
        musicButton.style.transform = 'scale(1.1)';
        musicButton.style.boxShadow = '0 0 30px rgba(255, 215, 0, 0.8)';
    });
    
    musicButton.addEventListener('mouseout', () => {
        musicButton.style.transform = 'scale(1)';
        musicButton.style.boxShadow = '0 0 20px rgba(255, 215, 0, 0.5)';
    });
    
    musicButton.addEventListener('click', () => {
        playMusic();
    });
    
    document.body.appendChild(musicButton);
}

// Función para iniciar el viaje
function startJourney() {
    // Animar movimiento de cámara hacia el planeta
    const targetZ = 3;
    const duration = 2000; // 2 segundos
    const startZ = camera.position.z;
    const startTime = Date.now();
    
    function animateCamera() {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        // Easing function para movimiento suave
        const easeProgress = 1 - Math.pow(1 - progress, 3);
        
        camera.position.z = startZ + (targetZ - startZ) * easeProgress;
        
        if (progress < 1) {
            requestAnimationFrame(animateCamera);
        } else {
            // Mover planeta a la izquierda y convertirlo en botón play
            movePlanetToLeft();
            journeyCompleted = true;
            
            // Cargar memorias después de mover el planeta
            setTimeout(() => {
                loadMemories();
            }, 1000);
        }
    }
    
    animateCamera();
}

// Función para mover el planeta a la parte superior central
function movePlanetToLeft() {
    const duration = 1500;
    const startTime = Date.now();
    const startX = planet.position.x;
    const startY = planet.position.y;
    const targetX = 0; // Centro horizontal
    const targetY = 3.2; // Parte superior
    const startScale = planet.scale.x;
    const targetScale = 0.4; // Tamaño mediano visible
    
    function animateMove() {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeProgress = 1 - Math.pow(1 - progress, 3);
        
        planet.position.x = startX + (targetX - startX) * easeProgress;
        planet.position.y = startY + (targetY - startY) * easeProgress;
        const scale = startScale + (targetScale - startScale) * easeProgress;
        planet.scale.set(scale, scale, scale);
        
        if (progress < 1) {
            requestAnimationFrame(animateMove);
        } else {
            // El planeta permanece visible como decoración
            console.log('Planeta posicionado exitosamente');
            createMusicButton();
        }
    }
    
    animateMove();
}

// Función para cargar y mostrar las memorias
async function loadMemories() {
    try {
        const response = await fetch('memories.json');
        const memories = await response.json();
        
        createMemoryCards(memories);
    } catch (error) {
        console.error('Error cargando memorias:', error);
        // Crear cards de ejemplo si no hay JSON
        createMemoryCards([
            {
                title: "Nuestro primer encuentro",
                date: "2024-02-14",
                description: "El día que nuestros caminos se cruzaron por primera vez...",
                image: "https://via.placeholder.com/300x200/FFD700/000?text=Memoria+1"
            },
            {
                title: "Nuestra primera cita",
                date: "2024-03-15", 
                description: "Una tarde inolvidable llena de risas y complicidad...",
                image: "https://via.placeholder.com/300x200/FFD700/000?text=Memoria+2"
            },
            {
                title: "El viaje sorpresa",
                date: "2024-07-20",
                description: "Cuando te llevé a ese lugar especial que tanto te gusta...",
                image: "https://via.placeholder.com/300x200/FFD700/000?text=Memoria+3"
            }
        ]);
    }
}

// Variables globales para las cards 3D
let memoryCards = [];
let currentCardIndex = 0;
let cardMeshes = [];
let selectedCard = null;
let raycaster = new THREE.Raycaster();
let mouse = new THREE.Vector2();
let mouseMoveX = 0;
let mouseMoveY = 0;
let journeyCompleted = false;
let isCardZoomed = false;
let closeButton = null;

// Sistema de corazones flotantes
let hearts = [];
let heartParticles = [];
let heartTexture = null;

// Cargar textura de corazón
const heartTextureLoader = new THREE.TextureLoader();
heartTexture = heartTextureLoader.load('assets/corazon.png');

// Función para crear corazones flotantes alrededor de las cards
function createFloatingHearts(cardMesh) {
    const heartCount = 5;
    
    for (let i = 0; i < heartCount; i++) {
        // Crear geometría de sprite para corazón con textura
        const heartGeometry = new THREE.PlaneGeometry(0.15, 0.15);
        const heartMaterial = new THREE.MeshBasicMaterial({ 
            map: heartTexture,
            transparent: true,
            opacity: 0.7,
            side: THREE.DoubleSide,
            alphaTest: 0.1
        });
        
        const heart = new THREE.Mesh(heartGeometry, heartMaterial);
        
        // Posicionar alrededor de la card (muy cerca para no bloquear)
        const angle = (i / heartCount) * Math.PI * 2;
        const radius = 0.9;
        const height = Math.sin(i * 0.5) * 0.5;
        
        heart.position.set(
            cardMesh.position.x + Math.cos(angle) * radius,
            cardMesh.position.y + height,
            cardMesh.position.z + Math.sin(angle) * radius
        );
        
        // Propiedades de animación
        heart.userData = {
            originalY: heart.position.y,
            angle: angle,
            radius: radius,
            speed: 0.01 + Math.random() * 0.02,
            amplitude: 0.3 + Math.random() * 0.4,
            phase: Math.random() * Math.PI * 2
        };
        
        scene.add(heart);
        hearts.push(heart);
    }
}

// Función para crear las cards de memorias como objetos 3D
function createMemoryCards(memories) {
    memoryCards = memories;
    
    // Crear contenedor para navegación
    const navContainer = document.createElement('div');
    navContainer.id = 'nav-container';
    navContainer.style.position = 'absolute';
    navContainer.style.bottom = '30px';
    navContainer.style.left = '50%';
    navContainer.style.transform = 'translateX(-50%)';
    navContainer.style.zIndex = '20';
    navContainer.style.display = 'flex';
    navContainer.style.gap = '20px';
    
    // Botón anterior
    const prevButton = document.createElement('button');
    prevButton.textContent = '← Anterior';
    prevButton.style.padding = '10px 15px';
    prevButton.style.backgroundColor = 'rgba(255, 215, 0, 0.8)';
    prevButton.style.color = '#000';
    prevButton.style.border = 'none';
    prevButton.style.borderRadius = '5px';
    prevButton.style.cursor = 'pointer';
    prevButton.style.fontSize = '14px';
    prevButton.addEventListener('click', () => navigateCards(-1));
    
    // Indicador de página
    const pageIndicator = document.createElement('span');
    pageIndicator.id = 'page-indicator';
    pageIndicator.style.color = '#FFD700';
    pageIndicator.style.fontSize = '16px';
    pageIndicator.style.fontWeight = 'bold';
    pageIndicator.textContent = '1 / ' + memories.length;
    
    // Botón siguiente
    const nextButton = document.createElement('button');
    nextButton.textContent = 'Siguiente →';
    nextButton.style.padding = '10px 15px';
    nextButton.style.backgroundColor = 'rgba(255, 215, 0, 0.8)';
    nextButton.style.color = '#000';
    nextButton.style.border = 'none';
    nextButton.style.borderRadius = '5px';
    nextButton.style.cursor = 'pointer';
    nextButton.style.fontSize = '14px';
    nextButton.addEventListener('click', () => navigateCards(1));
    
    navContainer.appendChild(prevButton);
    navContainer.appendChild(pageIndicator);
    navContainer.appendChild(nextButton);
    document.body.appendChild(navContainer);
    
    // Crear solo la primera card visible
    create3DCard(0, 0, -1);
    
    updateNavigationButtons();
    
    // Remover listener de mouse, ya no se necesita
    // window.addEventListener('mousemove', onMouseMove);
}

// Función para crear una card 3D
function create3DCard(memoryIndex, xPosition, zPosition) {
    if (memoryIndex >= memoryCards.length) return;
    
    const memory = memoryCards[memoryIndex];
    
    // Crear canvas para el texto
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    
    // Crear textura de papel antiguo
    function createPaperTexture() {
        const paperCanvas = document.createElement('canvas');
        paperCanvas.width = 256;
        paperCanvas.height = 256;
        const paperCtx = paperCanvas.getContext('2d');
        
        // Base color del papel antiguo (crema)
        paperCtx.fillStyle = '#F5F5DC';
        paperCtx.fillRect(0, 0, 256, 256);
        
        // Añadir textura de papel con ruido
        const imageData = paperCtx.createImageData(256, 256);
        const data = imageData.data;
        
        for (let i = 0; i < data.length; i += 4) {
            const noise = (Math.random() - 0.5) * 20;
            const x = (i / 4) % 256;
            const y = Math.floor((i / 4) / 256);
            
            // Patrón de fibras de papel
            const fiberNoise = Math.sin(x * 0.1) * Math.cos(y * 0.05) * 10;
            
            data[i] = Math.max(0, Math.min(255, 245 + noise + fiberNoise));     // R
            data[i + 1] = Math.max(0, Math.min(255, 245 + noise + fiberNoise)); // G
            data[i + 2] = Math.max(0, Math.min(255, 220 + noise + fiberNoise)); // B
            data[i + 3] = 255; // A
        }
        
        paperCtx.putImageData(imageData, 0, 0);
        return paperCanvas;
    }
    
    // Fondo con textura de papel antiguo
    const paperTexture = createPaperTexture();
    context.drawImage(paperTexture, 0, 0, canvas.width, canvas.height);
    
    // Añadir un borde sutil que simule el borde de una carta antigua
    context.strokeStyle = '#D2B48C';
    context.lineWidth = 8;
    context.strokeRect(15, 15, canvas.width - 30, canvas.height - 30);
    
    // Borde interior más fino
    context.strokeStyle = '#8B7355';
    context.lineWidth = 2;
    context.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
    
    // Cargar y dibujar imagen de la memoria
    const memoryImage = new Image();
    memoryImage.crossOrigin = 'anonymous';
    memoryImage.src = memory.image;
    
    memoryImage.onload = () => {
        // Calcular dimensiones proporcionales de la imagen
        const maxImgWidth = 350;
        const maxImgHeight = 250;
        
        let imgWidth = memoryImage.width;
        let imgHeight = memoryImage.height;
        
        // Ajustar proporcionalmente
        const aspectRatio = imgWidth / imgHeight;
        
        if (imgWidth > maxImgWidth) {
            imgWidth = maxImgWidth;
            imgHeight = imgWidth / aspectRatio;
        }
        
        if (imgHeight > maxImgHeight) {
            imgHeight = maxImgHeight;
            imgWidth = imgHeight * aspectRatio;
        }
        
        const imgX = (canvas.width - imgWidth) / 2;
        const imgY = 140;
        
        // Marco para la imagen
        context.fillStyle = '#8B7355';
        context.fillRect(imgX - 5, imgY - 5, imgWidth + 10, imgHeight + 10);
        
        context.drawImage(memoryImage, imgX, imgY, imgWidth, imgHeight);
        
        // Actualizar la textura después de cargar la imagen
        texture.needsUpdate = true;
    };
    
    // Título con estilo de tinta antigua
    context.fillStyle = '#2F1B14';
    context.font = 'bold 28px "Times New Roman", serif';
    context.textAlign = 'center';
    context.fillText(memory.title, canvas.width / 2, 60);
    
    // Fecha con estilo de tinta antigua
    context.fillStyle = '#5C4033';
    context.font = 'italic 18px "Times New Roman", serif';
    context.fillText(memory.date, canvas.width / 2, 90);
    
    // Línea separadora clásica
    context.strokeStyle = '#8B7355';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(60, 110);
    context.lineTo(canvas.width - 60, 110);
    context.stroke();
    
    // Descripción con estilo de carta antigua (debajo de la imagen)
    context.fillStyle = '#2F1B14';
    context.font = '16px "Times New Roman", serif';
    const words = memory.description.split(' ');
    let line = '';
    let y = 420; // Posición debajo de la imagen (aumentada la distancia)
    for (let word of words) {
        const testLine = line + word + ' ';
        const metrics = context.measureText(testLine);
        if (metrics.width > canvas.width - 80 && line !== '') {
            context.fillText(line, canvas.width / 2, y);
            line = word + ' ';
            y += 25;
        } else {
            line = testLine;
        }
    }
    context.fillText(line, canvas.width / 2, y);
    
    // Crear textura y material para la card
    const texture = new THREE.CanvasTexture(canvas);
    const cardMaterial = new THREE.MeshBasicMaterial({ 
        map: texture, 
        transparent: true,
        side: THREE.DoubleSide
    });
    
    // Crear plano para la card
    const cardGeometry = new THREE.PlaneGeometry(3, 3);
    const cardMesh = new THREE.Mesh(cardGeometry, cardMaterial);
    cardMesh.position.set(xPosition, 0, zPosition);
    cardMesh.userData = { memoryIndex, targetZ: zPosition, targetX: xPosition };
    
    scene.add(cardMesh);
    cardMeshes.push(cardMesh);
    
    // Crear corazones flotantes alrededor de la card
    createFloatingHearts(cardMesh);
    
    // Animación de entrada: mover desde atrás hacia la cámara
    const startZ = 10;
    const endZ = zPosition;
    
    cardMesh.position.z = startZ;
    cardMesh.scale.set(0.5, 0.5, 0.5);
    
    const duration = 800;
    const startTime = Date.now();
    
    function animateCard() {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeProgress = 1 - Math.pow(1 - progress, 3);
        
        cardMesh.position.z = startZ + (endZ - startZ) * easeProgress;
        const currentScale = 0.5 + (1 - 0.5) * easeProgress;
        cardMesh.scale.set(currentScale, currentScale, currentScale);
        
        if (progress < 1) {
            requestAnimationFrame(animateCard);
        }
    }
    
    animateCard();
}

// Función para navegar entre cards
function navigateCards(direction) {
    const newIndex = currentCardIndex + direction;
    
    if (newIndex < 0 || newIndex >= memoryCards.length) return;
    
    currentCardIndex = newIndex;
    
    // Animar salida de card actual
    if (cardMeshes.length > 0) {
        const currentCard = cardMeshes[0];
        animateCardExit(currentCard, direction, () => {
            scene.remove(currentCard);
        });
    }
    
    // Limpiar corazones anteriores
    hearts.forEach(heart => scene.remove(heart));
    hearts = [];
    
    // Esperar un poco y crear nueva card
    setTimeout(() => {
        cardMeshes = [];
        create3DCard(currentCardIndex, 0, -1);
        
        // Actualizar indicador de página
        document.getElementById('page-indicator').textContent = (currentCardIndex + 1) + ' / ' + memoryCards.length;
        
        updateNavigationButtons();
    }, 400);
}

// Función para animar salida de card
function animateCardExit(cardGroup, direction, callback) {
    const duration = 400;
    const startTime = Date.now();
    const startX = cardGroup.position.x;
    const startZ = cardGroup.position.z;
    const endX = startX + (direction * 5);
    const endZ = startZ + 5;
    
    function animateExit() {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeProgress = progress * progress;
        
        cardGroup.position.x = startX + (endX - startX) * easeProgress;
        cardGroup.position.z = startZ + (endZ - startZ) * easeProgress;
        cardGroup.scale.setScalar(1 - easeProgress * 0.5);
        
        if (progress < 1) {
            requestAnimationFrame(animateExit);
        } else {
            callback();
        }
    }
    
    animateExit();
}

// Función para manejar movimiento del mouse
function onMouseMove(event) {
    // Normalizar coordenadas del mouse (-1 a 1)
    mouseMoveX = (event.clientX / window.innerWidth) * 2 - 1;
    mouseMoveY = -(event.clientY / window.innerHeight) * 2 + 1;
    
    mouse.x = mouseMoveX;
    mouse.y = mouseMoveY;
}

// Función para calcular distancia entre mouse y card
function getDistanceToCard(cardGroup) {
    const vector = cardGroup.position.clone();
    vector.project(camera);
    
    const dx = vector.x - mouseMoveX;
    const dy = vector.y - mouseMoveY;
    
    return Math.sqrt(dx * dx + dy * dy);
}

// Función para actualizar botones de navegación
function updateNavigationButtons() {
    const prevButton = document.querySelector('#nav-container button:first-child');
    const nextButton = document.querySelector('#nav-container button:last-child');
    
    prevButton.disabled = currentCardIndex === 0;
    prevButton.style.opacity = currentCardIndex === 0 ? '0.5' : '1';
    
    nextButton.disabled = currentCardIndex >= memoryCards.length - 1;
    nextButton.style.opacity = currentCardIndex >= memoryCards.length - 1 ? '0.5' : '1';
}
// Inicializar sin fecha por defecto
dateDisplay.textContent = `Dime en qué fecha inició nuestro viaje`;

// Variables de animación
let rotation = 0;
const rotationSpeed = 0.003; // Rotación moderada como la Tierra

// Función de animación
function animate() {
    requestAnimationFrame(animate);

    // Rotación suave del planeta Venus (muy lenta)
    planet.rotation.y += rotationSpeed;


    // Cards estáticas, sin movimiento
    if (journeyCompleted) {
        cardMeshes.forEach(cardMesh => {
            // Sin rotación, completamente estáticas para facilitar lectura
            // cardMesh.rotation.y += 0.003;
        });
    }

    // Animar lluvia de estrellas
    const positions = stars.geometry.attributes.position.array;
    for (let i = 0; i < starCount; i++) {
        positions[i * 3 + 1] -= starVelocities[i]; // mover hacia abajo

        // Resetear estrella cuando llegue abajo
        if (positions[i * 3 + 1] < -10) {
            positions[i * 3 + 1] = Math.random() * 5 + 15; // reiniciar arriba
            positions[i * 3] = (Math.random() - 0.5) * 20; // nueva posición x
            positions[i * 3 + 2] = (Math.random() - 0.5) * 20; // nueva posición z
        }
    }
    stars.geometry.attributes.position.needsUpdate = true;

    // Animar corazones flotantes con billboard effect
    hearts.forEach((heart, index) => {
        const time = Date.now() * 0.001;
        const data = heart.userData;
        
        // Billboard effect - siempre mira a la cámara
        heart.lookAt(camera.position);
        
        // Movimiento circular suave
        heart.position.x = cardMeshes[0]?.position.x + Math.cos(data.angle + time * data.speed) * data.radius;
        heart.position.z = cardMeshes[0]?.position.z + Math.sin(data.angle + time * data.speed) * data.radius;
        
        // Movimiento vertical flotante
        heart.position.y = data.originalY + Math.sin(time * 2 + data.phase) * data.amplitude;
        
        // Efecto de fade in/out sutil
        heart.material.opacity = 0.6 + Math.sin(time * 3 + data.phase) * 0.2;
    });

    renderer.render(scene, camera);
}

// Manejar clics en las cards para zoom y en el planeta para música
renderer.domElement.addEventListener('click', (event) => {
    if (isCardZoomed || cardMeshes.length === 0) return;
    
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(cardMeshes);
    
    if (intersects.length > 0) {
        zoomInCard(intersects[0].object);
    } else if (journeyCompleted) {
        // Verificar si se hizo clic en el planeta
        const planetIntersects = raycaster.intersectObject(planet);
        if (planetIntersects.length > 0) {
            playMusic();
        }
    }
});

// Función para hacer zoom a la card
function zoomInCard(card) {
    isCardZoomed = true;
    const duration = 600;
    const startTime = Date.now();
    const startZ = card.position.z;
    const startScale = card.scale.x;
    const targetZ = -4;
    const targetScale = 2.5;
    
    function animateZoom() {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeProgress = 1 - Math.pow(1 - progress, 3);
        
        card.position.z = startZ + (targetZ - startZ) * easeProgress;
        const scale = startScale + (targetScale - startScale) * easeProgress;
        card.scale.set(scale, scale, scale);
        
        if (progress < 1) {
            requestAnimationFrame(animateZoom);
        } else {
            showCloseButton();
        }
    }
    
    animateZoom();
}

// Función para alejar la card
function zoomOutCard() {
    if (cardMeshes.length === 0) return;
    
    const card = cardMeshes[0];
    const duration = 600;
    const startTime = Date.now();
    const startZ = card.position.z;
    const startScale = card.scale.x;
    const targetZ = -1;
    const targetScale = 1;
    
    function animateZoomOut() {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeProgress = 1 - Math.pow(1 - progress, 3);
        
        card.position.z = startZ + (targetZ - startZ) * easeProgress;
        const scale = startScale + (targetScale - startScale) * easeProgress;
        card.scale.set(scale, scale, scale);
        
        if (progress < 1) {
            requestAnimationFrame(animateZoomOut);
        } else {
            isCardZoomed = false;
        }
    }
    
    animateZoomOut();
    hideCloseButton();
}

// Función para mostrar el botón de cerrar
function showCloseButton() {
    closeButton = document.createElement('button');
    closeButton.innerHTML = '✕';
    closeButton.style.position = 'absolute';
    closeButton.style.top = '20px';
    closeButton.style.right = '20px';
    closeButton.style.width = '50px';
    closeButton.style.height = '50px';
    closeButton.style.borderRadius = '50%';
    closeButton.style.backgroundColor = 'rgba(255, 215, 0, 0.9)';
    closeButton.style.color = '#000';
    closeButton.style.border = '2px solid #FFA500';
    closeButton.style.fontSize = '24px';
    closeButton.style.fontWeight = 'bold';
    closeButton.style.cursor = 'pointer';
    closeButton.style.zIndex = '100';
    closeButton.style.display = 'flex';
    closeButton.style.alignItems = 'center';
    closeButton.style.justifyContent = 'center';
    closeButton.style.boxShadow = '0 0 20px rgba(255, 215, 0, 0.6)';
    closeButton.style.transition = 'all 0.3s ease';
    
    closeButton.addEventListener('mouseover', () => {
        closeButton.style.transform = 'scale(1.1)';
        closeButton.style.boxShadow = '0 0 30px rgba(255, 215, 0, 0.9)';
    });
    
    closeButton.addEventListener('mouseout', () => {
        closeButton.style.transform = 'scale(1)';
        closeButton.style.boxShadow = '0 0 20px rgba(255, 215, 0, 0.6)';
    });
    
    closeButton.addEventListener('click', () => {
        zoomOutCard();
    });
    
    document.body.appendChild(closeButton);
    
    // Ocultar botones de navegación
    const navContainer = document.getElementById('nav-container');
    if (navContainer) {
        navContainer.style.display = 'none';
    }
}

// Función para ocultar el botón de cerrar
function hideCloseButton() {
    if (closeButton) {
        document.body.removeChild(closeButton);
        closeButton = null;
    }
    
    // Mostrar botones de navegación
    const navContainer = document.getElementById('nav-container');
    if (navContainer) {
        navContainer.style.display = 'flex';
    }
}

// Función para reproducir música
function playMusic() {
    if (!youtubePlayer) {
        // Si el reproductor no está listo, intentar crearlo
        if (isYoutubeReady) {
            const playerContainer = document.getElementById('youtube-player');
            if (!playerContainer) {
                const newPlayerContainer = document.createElement('div');
                newPlayerContainer.id = 'youtube-player';
                newPlayerContainer.style.position = 'absolute';
                newPlayerContainer.style.top = '-9999px';
                newPlayerContainer.style.left = '-9999px';
                document.body.appendChild(newPlayerContainer);
            }
            
            youtubePlayer = new YT.Player('youtube-player', {
                height: '1',
                width: '1',
                videoId: YOUTUBE_VIDEO_ID,
                playerVars: {
                    autoplay: 1,
                    loop: 1,
                    playlist: YOUTUBE_VIDEO_ID
                }
            });
        } else {
            console.log('API de YouTube aún no está lista');
        }
        return;
    }
    
    // Verificar el estado del reproductor
    const playerState = youtubePlayer.getPlayerState();
    
    if (playerState === YT.PlayerState.PLAYING) {
        youtubePlayer.pauseVideo();
    } else {
        youtubePlayer.playVideo();
    }
}

// Manejar redimensionamiento de ventana
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Iniciar animación
animate();
