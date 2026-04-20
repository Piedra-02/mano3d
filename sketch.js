let handData = null;
let modo = "DIBUJO"; 
let formaActual = "trazo";
let colorActual = "#44ff44";
let tamanoActual = 60;
let objetos = [];
let trazoActual = [];
let agarrado = null;
let chispas = []; 

let pX = 0, pY = 0, lastX = 0, lastY = 0;
let persistenciaDibujo = 0; 
let contadorBorrar = 0;
const SUAVE = 0.85;

let botonesUI = [];

const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({ 
    maxNumHands: 1, 
    modelComplexity: 0, 
    minDetectionConfidence: 0.6, 
    minTrackingConfidence: 0.6 
});

hands.onResults(results => { handData = results; });

function setup() {
    createCanvas(windowWidth, windowHeight, WEBGL);
    const videoElement = document.getElementById('webcam');
    const camera = new Camera(videoElement, {
        onFrame: async () => { await hands.send({image: videoElement}); },
        width: 1280, height: 720
    });
    camera.start();
    setTimeout(inicializarBotones, 1000);
}

function inicializarBotones() {
    botonesUI = [];
    const colores = [
        {id: 'red', val: '#ff4444', tipo: 'color'},
        {id: 'blue', val: '#4444ff', tipo: 'color'},
        {id: 'yellow', val: '#ffff44', tipo: 'color'},
        {id: 'green', val: '#44ff44', tipo: 'color'}
    ];
    const formas = [
        {id: 'trazo', val: 'trazo', tipo: 'forma'},
        {id: 'cuadrado', val: 'cuadrado', tipo: 'forma'},
        {id: 'circulo', val: 'circulo', tipo: 'forma'},
        {id: 'cubo', val: 'cubo', tipo: 'forma'},
        {id: 'esfera', val: 'esfera', tipo: 'forma'}
    ];

    colores.forEach((c, i) => {
        botonesUI.push({ x: 45, y: height/2 - 120 + (i * 75), r: 60, ...c });
    });
    formas.forEach((f, i) => {
        botonesUI.push({ x: width - 45, y: height/2 - 150 + (i * 75), r: 60, ...f });
    });
}

function draw() {
    background(0); 
    translate(-width/2, -height/2);

    if (handData && handData.multiHandLandmarks && handData.multiHandLandmarks.length > 0) {
        let landmarks = handData.multiHandLandmarks[0];
        push(); drawSkeleton(landmarks); pop();

        let iUp = landmarks[8].y < landmarks[6].y;
        let mUp = landmarks[12].y < landmarks[10].y;
        let aUp = landmarks[16].y < landmarks[14].y;
        let pUp = landmarks[20].y < landmarks[18].y;

        if (iUp && mUp && !aUp && !pUp) { if(modo !== "DIBUJO") { modo = "DIBUJO"; actualizarTexto(); } }
        else if (!iUp && mUp && aUp && pUp) { if(modo !== "AGARRAR") { modo = "AGARRAR"; actualizarTexto(); } }
        else if (iUp && mUp && aUp && pUp) { if(modo !== "ROTAR") { modo = "ROTAR"; actualizarTexto(); } }

        if (iUp && pUp && !mUp && !aUp) {
            contadorBorrar++;
            if (contadorBorrar > 25) { objetos = []; trazoActual = []; contadorBorrar = 0; }
        } else { contadorBorrar = 0; }

        let rawX = (1 - landmarks[8].x) * width;
        let rawY = landmarks[8].y * height;
        let x4 = (1 - landmarks[4].x) * width;
        let y4 = landmarks[4].y * height;

        pX = lerp(lastX || rawX, rawX, SUAVE);
        pY = lerp(lastY || rawY, rawY, SUAVE);
        let distPinch = dist(rawX, rawY, x4, y4);
        let haciendoPellizco = distPinch < 45;

        let sobreUI = false;
        for (let btn of botonesUI) {
            if (dist(pX, pY, btn.x, btn.y) < btn.r) {
                sobreUI = true;
                if (btn.tipo === 'color' && colorActual !== btn.val) {
                    colorActual = btn.val;
                    actualizarUIHTML('.left', btn.id);
                } else if (btn.tipo === 'forma' && formaActual !== btn.val) {
                    formaActual = btn.val;
                    actualizarUIHTML('.right', btn.id);
                }
            }
        }

        if (!sobreUI) {
            if (modo === "DIBUJO") {
                if (haciendoPellizco) {
                    if (formaActual === "trazo") {
                        trazoActual.push({x: pX, y: pY, z: 0});
                        for(let i=0; i<2; i++) chispas.push(new ChispaOptimized(pX, pY));
                    } else if (persistenciaDibujo === 0) {
                        objetos.push({ tipo: formaActual, color: colorActual, centro: {x: pX, y: pY}, rotX: 0, rotY: 0, tam: tamanoActual });
                        persistenciaDibujo = 15; 
                    }
                } else {
                    if (persistenciaDibujo > 0) persistenciaDibujo--;
                    if (trazoActual.length > 2) {
                        objetos.push({ tipo: "trazo", puntos: [...trazoActual], color: colorActual, centro: calcularCentro(trazoActual), rotX: 0, rotY: 0 });
                    }
                    trazoActual = [];
                }
            } 
            else if ((modo === "AGARRAR" || modo === "ROTAR") && haciendoPellizco) {
                if (!agarrado) agarrado = objetos.find(o => dist(pX, pY, o.centro.x, o.centro.y) < 80);
                if (agarrado) {
                    if (modo === "AGARRAR") {
                        let dx = pX - lastX; let dy = pY - lastY;
                        if (agarrado.tipo === "trazo") agarrado.puntos.forEach(p => { p.x += dx; p.y += dy; });
                        agarrado.centro.x += dx; agarrado.centro.y += dy;
                    } else {
                        agarrado.rotY += (pX - lastX) * 0.02; agarrado.rotX += (pY - lastY) * 0.02;
                    }
                }
            } else { agarrado = null; }
        }
        
        lastX = pX; lastY = pY;
        actualizarChispas();
        dibujarCursor(pX, pY, distPinch, sobreUI);
    }

    for (let o of objetos) {
        push();
        translate(o.centro.x, o.centro.y, 0);
        rotateX(o.rotX); rotateY(o.rotY);
        let col = o.color;
        let isSelected = (o === agarrado || (agarrado === null && dist(pX, pY, o.centro.x, o.centro.y) < 80));
        
        if (isSelected) {
            col = (modo === "AGARRAR") ? "#ff0066" : "#ffff00";
            stroke(255); strokeWeight(3);
        } else { noStroke(); }
        
        fill(col);
        if (o.tipo === "cuadrado") rect(-o.tam/2, -o.tam/2, o.tam, o.tam);
        else if (o.tipo === "circulo") ellipse(0, 0, o.tam);
        else if (o.tipo === "cubo") box(o.tam);
        else if (o.tipo === "esfera") sphere(o.tam/2);
        else if (o.tipo === "trazo") {
            translate(-o.centro.x, -o.centro.y, 0);
            dibujarLineaMate(o.puntos, col, isSelected);
        }
        pop();
    }
    if (trazoActual.length > 0) dibujarLineaMate(trazoActual, colorActual, false);
}

class ChispaOptimized {
    constructor(x, y) {
        this.pos = createVector(x, y);
        this.vel = p5.Vector.random2D().mult(random(4, 8));
        this.vida = 255;
        this.acc = createVector(0, 0.2);
    }
    actualizar() {
        this.vel.add(this.acc);
        this.pos.add(this.vel);
        this.vida -= 18;
    }
    dibujar() {
        stroke(200, 230, 255, this.vida);
        strokeWeight(2);
        point(this.pos.x, this.pos.y);
    }
}

function actualizarChispas() {
    for (let i = chispas.length - 1; i >= 0; i--) {
        chispas[i].actualizar(); chispas[i].dibujar();
        if (chispas[i].vida <= 0) chispas.splice(i, 1);
    }
}

// NUEVA FUNCIÓN: Trazo Mate Intenso y Sólido
function dibujarLineaMate(puntos, colBase, seleccionado) {
    if (puntos.length < 2) return;
    noFill();
    
    if (seleccionado) {
        stroke(255); 
        strokeWeight(12); // Borde de selección
        beginShape(); for(let p of puntos) vertex(p.x, p.y, p.z); endShape();
    }
    
    stroke(colBase); 
    strokeWeight(8); // Grosor mate sólido
    beginShape(); 
    for(let p of puntos) vertex(p.x, p.y, p.z); 
    endShape();
}

function drawSkeleton(landmarks) {
    stroke(0, 255, 204, 80); strokeWeight(1);
    for (const conn of HAND_CONNECTIONS) {
        let s = landmarks[conn[0]], e = landmarks[conn[1]];
        line((1 - s.x) * width, s.y * height, 0, (1 - e.x) * width, e.y * height, 0);
    }
}

function calcularCentro(pts) {
    let x = pts.reduce((a, b) => a + b.x, 0) / pts.length;
    let y = pts.reduce((a, b) => a + b.y, 0) / pts.length;
    return {x, y};
}

function dibujarCursor(x, y, d, sobreUI) {
    push(); translate(x, y, 10);
    let c = colorActual;
    if (modo === "AGARRAR") c = "#ff0066";
    if (modo === "ROTAR") c = "#ffff00";
    if (sobreUI) { stroke(255); sphere(15); } 
    else { noStroke(); fill(d < 45 ? 255 : c); sphere(d < 45 ? 5 : 10); }
    pop();
}

function actualizarUIHTML(side, id) {
    document.querySelectorAll(side + ' .btn').forEach(b => b.classList.remove('active'));
    let el = document.querySelector(`.${id}`);
    if(el) el.classList.add('active');
    actualizarTexto();
}

function actualizarTexto() {
    let txt = document.getElementById('modo-texto');
    if (txt) txt.innerText = `MODO: ${modo} | FORMA: ${formaActual.toUpperCase()}`;
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); inicializarBotones(); }