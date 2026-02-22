///////////////////////////////////////////////////////////
//  A simple WebGL program to show how to load JSON model
//
var gl;
var canvas;

var buf;
var indexBuf;
var cubeNormalBuf;
var texBuf;

var skyboxBuf;
var skyboxIndexBuf;

var spBuf;
var spIndexBuf;
var spNormalBuf;

var matrixStack = [];
var animation;
var spVerts = [];
var spIndicies = [];
var spNormals = [];
var spTexCoords=[];

var zAngle = 0.0;
var yAngle = 0.0;

var distance_from_y = 9.0;

var prevMouseX = 0;
var prevMouseY = 0;
var aPositionLocation;
var aTexCoordLocation;
var aNormalLocation;
var uVMatrixLocation;
var uMMatrixLocation;
var uPMatrixLocation;

var teapotVertexPositionBuffer;
var teapotVertexNormalBuffer;
var teapotVertexIndexBuffer;

var uDiffuseTermLocation;
var uEyePosLocation;
var uCubeMapLocation;
var uDiffuseColorLocation;
var uShinyLocation;
var cubeMapTexture;
var vMatrix = mat4.create(); // view matrix
var mMatrix = mat4.create(); // model matrix
var pMatrix = mat4.create(); //projection matrix
var cubeMapPath="./";
var eyePos = [0, 2.0, 10];
var uAmbientColor =[0.0, 0.0, 0.0];
var uLightPos =[5, 3, 4];
var uLightColor= [0.8, 0.8, 0.8];
var uShininess=20;
var earthTexture;
var woodTexture;
var netTexture;
input_JSON = "teapot.json";

////////////////////////////////////////////////////////////////////
const vertexShaderCodeforReflection = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;

out vec3 vWorldNormal;
out vec3 vWorldPos;

void main() {
  vec4 worldPos= uMMatrix * vec4(aPosition,1.0);
  vWorldPos=worldPos.xyz;
  mat3 normalMatrix=transpose(inverse(mat3(uMMatrix)));
  vWorldNormal= normalize(normalMatrix* aNormal);
  gl_Position = uPMatrix*uVMatrix*worldPos;
  gl_PointSize=3.0;
}`;

const fragShaderCodeforReflection = `#version 300 es
precision mediump float;

in vec3 vWorldNormal;
in vec3 vWorldPos;
out vec4 fragColor;

uniform samplerCube cubeMap;
uniform vec3 uEyePos;
uniform vec3 uLightPos;
uniform vec3 uLightColor;
uniform vec3 uAmbientColor;
uniform vec4 uDiffuseColor;
uniform float uShininess;
uniform float uShiny;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uLightPos - vWorldPos);
  vec3 V = normalize(uEyePos - vWorldPos);
  vec3 Renv = reflect(-V, N);

  // Phong lighting
  float diff = max(dot(N, L), 0.0);
  vec3 R = reflect(-L, N);
  float spec = pow(max(dot(R, V), 0.0), uShininess);

  vec3 ambient = uAmbientColor * uDiffuseColor.rgb * uShiny;
  vec3 diffuse = uLightColor * diff * uDiffuseColor.rgb * uShiny;
  vec3 specular = uLightColor * spec;

  vec3 phong = ambient + diffuse + specular;

  // Reflection
  vec3 reflectedColor = texture(cubeMap, Renv).rgb;
 fragColor =  vec4(reflectedColor + phong,1.0);

}`;


const vertexShaderCodeforRefraction = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;

uniform mat4 uMMatrix;
uniform mat4 uVMatrix;
uniform mat4 uPMatrix;

out vec3 vWorldPos;
out vec3 vWorldNormal;

void main() {
    vec4 worldPos = uMMatrix * vec4(aPosition, 1.0);
    vWorldPos = worldPos.xyz;
    mat3 normalMatrix=transpose(inverse(mat3(uMMatrix)));
    vWorldNormal= normalize(normalMatrix* aNormal);

    gl_Position = uPMatrix * uVMatrix * worldPos;
}`

const fragShaderCodeforRefraction=`#version 300 es
precision mediump float;

uniform samplerCube cubeMap;
uniform vec3 uEyePos;
uniform float eta;

in vec3 vWorldPos;
in vec3 vWorldNormal;
out vec4 fragColor;

void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uEyePos - vWorldPos);

    vec3 directionRefraction = refract(-L, N, eta);
    vec4 cubeMapRefractCol = texture(cubeMap, directionRefraction);

    fragColor = cubeMapRefractCol;
}`
const vertexShaderCodeforTexture = `#version 300 es
in vec3 aPosition;
in vec2 aTexCoords;
in vec3 aNormal;
uniform mat4 uMMatrix;
uniform mat4 uPMatrix;
uniform mat4 uVMatrix;

out vec2 fragTexCoord;
out vec3 vWorldNormal;
out vec3 vWorldPos;

void main() {
  vec4 worldPos= uMMatrix * vec4(aPosition,1.0);
  vWorldPos=worldPos.xyz;
  vWorldNormal = mat3(transpose(inverse(uMMatrix))) * aNormal;
  mat4 projectionModelView;
	projectionModelView=uPMatrix*uVMatrix*uMMatrix;

  // pass texture coordinate to frag shader
  fragTexCoord = aTexCoords;

  // calcuie clip space position
  gl_Position =  projectionModelView * vec4(aPosition,1.0);
}`;

const fragShaderCodeforTexture = `#version 300 es
precision highp float;

in vec2 fragTexCoord;
in vec3 vWorldNormal;
in vec3 vWorldPos;
out vec4 fragColor;

uniform sampler2D imageTexture;
uniform samplerCube cubeMap;

uniform vec3 uEyePos;
uniform vec3 uLightPos;
uniform vec3 uLightColor;
uniform vec3 uAmbientColor;
uniform float uShininess;
uniform int uIsSkybox;
uniform int uDisableLighting; 

void main() {
    if (uIsSkybox == 1) {
        vec3 dir = normalize(vWorldPos);
        fragColor = texture(cubeMap, dir);
    } 
    else { 
      vec4 texColor = texture(imageTexture, fragTexCoord);
      if (texColor.a < 0.1) {
         discard;
      }
    vec3 finalColor;
    if (uDisableLighting == 1) {
      finalColor = uAmbientColor * texColor.rgb; 
    } 
    else {
      vec3 N = normalize(vWorldNormal);
      vec3 L = normalize(uLightPos - vWorldPos);
      vec3 V = normalize(uEyePos - vWorldPos);
      vec3 R = reflect(-L, N);
      vec3 ambient = uAmbientColor * texColor.rgb;
      float diff = max(dot(N, L), 0.0);
      vec3 diffuse = diff * uLightColor * texColor.rgb;
      float spec = pow(max(dot(R, V), 0.0), uShininess);
      vec3 specular = spec * uLightColor;

      finalColor = ambient + diffuse + specular; }
  fragColor = vec4(finalColor, texColor.a);
}}`;
function vertexShaderSetup(vertexShaderCode) {
  shader = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(shader, vertexShaderCode);
  gl.compileShader(shader);
  // Error check whether the shader is compiled correctly
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    alert(gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

function fragmentShaderSetup(fragShaderCode) {
  shader = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(shader, fragShaderCode);
  gl.compileShader(shader);
  // Error check whether the shader is compiled correctly
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    alert(gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

function initShaders(vertexShaderCode,fragShaderCode) {
  var vertexShader = vertexShaderSetup(vertexShaderCode);
  var fragmentShader = fragmentShaderSetup(fragShaderCode);
  var shaderProgram = gl.createProgram();
  // attach the shaders
  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  //link the shader program
  gl.linkProgram(shaderProgram);

  // check for compilation and linking status
  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    console.log(gl.getShaderInfoLog(vertexShader));
    console.log(gl.getShaderInfoLog(fragmentShader));
  }

  return shaderProgram;
}

function initGL(canvas) {
  try {
    gl = canvas.getContext("webgl2"); // the graphics webgl2 context
    if (!gl) {
      // Fallback to WebGL 1.0 if WebGL 2.0 is not available
      gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    }
    gl.viewportWidth = canvas.width; // the width of the canvas
    gl.viewportHeight = canvas.height; // the height
  } catch (e) {
    console.error("WebGL initialization error:", e);
  }
  if (!gl) {
    alert("WebGL initialization failed. Your browser may not support WebGL.");
    return false;
  }
  return true;
}

function degToRad(degrees) {
  return (degrees * Math.PI) / 180;
}

function pushMatrix(stack, m) {
  //necessary because javascript only does shallow push
  var copy = mat4.create(m);
  stack.push(copy);
}

function popMatrix(stack) {
  if (stack.length > 0) {
    return stack.pop();
  }
  else {
    console.log("stack has no matrix to pop!");}
}
function initTextures(textureFile) {
  var tex = gl.createTexture();
  tex.image = new Image();
  tex.image.onload = function () {
    handleTextureLoaded(tex);
  };
  tex.image.onerror = function () {
    console.error("Failed to load texture:", textureFile);
    alert("Failed to load texture: " + textureFile);
  };
  tex.image.src = textureFile;
  return tex;
}

function handleTextureLoaded(texture) {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1); // use it to flip Y if needed
  gl.texImage2D(
    gl.TEXTURE_2D, // 2D texture
    0, // mipmap level
    gl.RGB, // internal format
    gl.RGB, // format
    gl.UNSIGNED_BYTE, // type of data
    texture.image // array or <img>
  );

  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR
  );

  drawScene();
}
function initCubeMap(){
  const faceImages=[
    {
      target: gl.TEXTURE_CUBE_MAP_POSITIVE_X,
      url: cubeMapPath.concat("posx.jpg"),
    },
    {
      target: gl.TEXTURE_CUBE_MAP_NEGATIVE_X,
      url: cubeMapPath.concat("negx.jpg"),
    },
    {
      target: gl.TEXTURE_CUBE_MAP_POSITIVE_Y,
      url: cubeMapPath.concat("posy.jpg"),
    },
    {
      target: gl.TEXTURE_CUBE_MAP_NEGATIVE_Y,
      url: cubeMapPath.concat("negy.jpg"),
    },
    {
      target: gl.TEXTURE_CUBE_MAP_POSITIVE_Z,
      url: cubeMapPath.concat("posz.jpg"),
    },
    {
      target: gl.TEXTURE_CUBE_MAP_NEGATIVE_Z,
      url: cubeMapPath.concat("negz.jpg"),
    },
  ]
  cubeMapTexture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP,cubeMapTexture);
    const level=0;
    const internalFormat= gl.RGBA;
    const width = 512;
    const height = 512;
    const format= gl.RGBA;
    const type=gl.UNSIGNED_BYTE;
  faceImages.forEach(face=>{
    gl.texImage2D(face.target,level,internalFormat,width,height,0,format,type,null);
  });
    let loaded=0;
    faceImages.forEach(face=>{
    const image=new Image();
    image.src=face.url;
    image.onload=()=>{
      gl.bindTexture(gl.TEXTURE_CUBE_MAP,cubeMapTexture);
      gl.texImage2D(face.target,level,internalFormat,format,type,image);
      loaded++;
      if(loaded==6){
        gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        drawScene();
      }
    };
    image.onerror=()=>{
      console.error("Failed to load cube map face:", face.url);
      alert("Failed to load cube map face: " + face.url);
    };
  });
}
function initTeapot(){
  var request = new XMLHttpRequest();
  request.open("GET", input_JSON);
  // MIME: Multipurpose Internet Mail Extensions
  // It lets users exchange different kinds of data files
  request.overrideMimeType("application/json");
  request.onreadystatechange = function () {
    //request.readyState == 4 means operation is done
    if (request.readyState == 4) {
      processTeapot(JSON.parse(request.responseText));
    }
  };
  request.send();
}

function processTeapot(teapotData) {
  teapotVertexPositionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, teapotVertexPositionBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array(teapotData.vertexPositions),
    gl.STATIC_DRAW
  );
  teapotVertexPositionBuffer.numItems = teapotData.vertexPositions.length / 3;

  teapotVertexIndexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, teapotVertexIndexBuffer);
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint32Array(teapotData.indices),
    gl.STATIC_DRAW
  );
  teapotVertexIndexBuffer.itemSize = 1;
  teapotVertexIndexBuffer.numItems = teapotData.indices.length;

  if (teapotData.vertexNormals) {
  teapotVertexNormalBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, teapotVertexNormalBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(teapotData.vertexNormals), gl.STATIC_DRAW);
  teapotVertexNormalBuffer.numItems = teapotData.vertexNormals.length / 3;
} else {
  console.warn("Model has no vertexNormals");
}

  drawScene();
}

function drawTeapot(color,reflection) {
  if (aPositionLocation >= 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, teapotVertexPositionBuffer);
    gl.vertexAttribPointer(aPositionLocation, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(aPositionLocation);
  }
  if (aNormalLocation >= 0 && teapotVertexNormalBuffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, teapotVertexNormalBuffer);
    gl.vertexAttribPointer(aNormalLocation, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(aNormalLocation);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, teapotVertexIndexBuffer);

  // Resolve uniform locations from the currently active program
  var currentProgram = gl.getParameter(gl.CURRENT_PROGRAM);
  var uM = gl.getUniformLocation(currentProgram, "uMMatrix");
  var uV = gl.getUniformLocation(currentProgram, "uVMatrix");
  var uP = gl.getUniformLocation(currentProgram, "uPMatrix");
  var uEye = gl.getUniformLocation(currentProgram, "uEyePos");
  var uCube = gl.getUniformLocation(currentProgram, "cubeMap");
  var uDiffColor = gl.getUniformLocation(currentProgram, "uDiffuseColor");
  var uShinyAny = gl.getUniformLocation(currentProgram, "uShiny");

  if (uM) gl.uniformMatrix4fv(uM, false, mMatrix);
  if (uV) gl.uniformMatrix4fv(uV, false, vMatrix);
  if (uP) gl.uniformMatrix4fv(uP, false, pMatrix);
  if (uEye) gl.uniform3fv(uEye, eyePos);
  // Note: do not (re)bind cube map here; caller is responsible per-program
  if (uDiffColor) gl.uniform4fv(uDiffColor, color);
  if (uShinyAny && typeof reflection === 'number') gl.uniform1f(uShinyAny, reflection);

  gl.drawElements(gl.TRIANGLES, teapotVertexIndexBuffer.numItems, gl.UNSIGNED_INT, 0);
}
function initCubeBuffer() {
  var vertices = [
    // Front face
    -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
    // Back face
    -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5,
    // Top face
    -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
    // Bottom face
    -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5,
    // Right face
    0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5,
    // Left face
    -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
  ];
  buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  buf.itemSize = 3;
  buf.numItems = vertices.length / 3;

  var normals = [
    // Front face
    0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0,
    // Back face
    0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0,
    // Top face
    0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0,
    // Bottom face
    0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0,
    // Right face
    1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0,
    // Left face
    -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0, -1.0, 0.0, 0.0,
  ];
  cubeNormalBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cubeNormalBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);
  cubeNormalBuf.itemSize = 3;
  cubeNormalBuf.numItems = normals.length / 3;

  var indices = [
    0,1,2,0,2,3, // Front face
    4,5,6,4,6,7, // Back face
    8,9,10,8,10,11, // Top face
    12,13,14,12,14,15, // Bottom face
    16,17,18,16,18,19, // Right face
    20, 21, 22,20,22,23, // Left face
  ];
  indexBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuf);
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint16Array(indices),
    gl.STATIC_DRAW
  );
  indexBuf.itemSize = 1;
  indexBuf.numItems = indices.length;

  var texCoords=[
  //front
  0.0, 0.0,
  1.0, 0.0,
  1.0, 1.0,
  0.0, 1.0,

  //Back
  1.0, 0.0,
  0.0, 0.0,
  0.0, 1.0,
  1.0, 1.0,

  //top
  0.0, 1.0,
  0.0, 0.0,
  1.0, 0.0,
  1.0, 1.0,

  //Bottom
  1.0, 1.0,
  0.0, 1.0,
  0.0, 0.0,
  1.0, 0.0,

  //Right
  0.0, 0.0,
  1.0, 0.0,
  1.0, 1.0,
  0.0, 1.0,

  //Left
  1.0, 0.0,
  0.0, 0.0,
  0.0, 1.0,
  1.0, 1.0,
];
texBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, texBuf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(texCoords), gl.STATIC_DRAW);
texBuf.itemSize = 2;
texBuf.numItems = texCoords.length / 2;
}

function initSkyboxBuffer() {
  // Same vertices as regular cube
  var vertices = [
    // Front face
    -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
    // Back face
    -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5,
    // Top face
    -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
    // Bottom face
    -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5,
    // Right face
    0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5,
    // Left face
    -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
  ];
  
  skyboxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyboxBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  skyboxBuf.itemSize = 3;
  skyboxBuf.numItems = vertices.length / 3;

  // Inside-out indices for skybox
  var skyboxIndices = [
    0,2,1,0,3,2, // Front face (reversed)
    4,6,5,4,7,6, // Back face (reversed)
    8,10,9,8,11,10, // Top face (reversed)
    12,14,13,12,15,14, // Bottom face (reversed)
    16,18,17,16,19,18, // Right face (reversed)
    20,22,21,20,23,22, // Left face (reversed)
  ];
  
  skyboxIndexBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, skyboxIndexBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(skyboxIndices), gl.STATIC_DRAW);
  skyboxIndexBuf.itemSize = 1;
  skyboxIndexBuf.numItems = skyboxIndices.length;
}
function drawCube(color,reflection) {
  if (aPositionLocation >= 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.vertexAttribPointer(aPositionLocation, buf.itemSize, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(aPositionLocation);
  }

  // normals (if present in current shader)
  if (aNormalLocation >= 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, cubeNormalBuf);
    gl.vertexAttribPointer(aNormalLocation, cubeNormalBuf.itemSize, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(aNormalLocation);
  }

  // texcoords (if present in current shader)
  if (aTexCoordLocation >= 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, texBuf);
    gl.vertexAttribPointer(aTexCoordLocation, texBuf.itemSize, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(aTexCoordLocation);
  }

  // indices
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuf);

  if (uMMatrixLocation) gl.uniformMatrix4fv(uMMatrixLocation, false, mMatrix);
  if (uVMatrixLocation) gl.uniformMatrix4fv(uVMatrixLocation, false, vMatrix);
  if (uPMatrixLocation) gl.uniformMatrix4fv(uPMatrixLocation, false, pMatrix);
  if (uEyePosLocation) gl.uniform3fv(uEyePosLocation,eyePos);

  gl.drawElements(gl.TRIANGLES, indexBuf.numItems, gl.UNSIGNED_SHORT, 0);
}
function initSphere(nslices, nstacks, radius) {
  for (var i = 0; i <= nslices; i++) {
    var angle = (i * Math.PI) / nslices;
    var comp1 = Math.sin(angle);
    var comp2 = Math.cos(angle);

    for (var j = 0; j <= nstacks; j++) {
      var phi = (j * 2 * Math.PI) / nstacks;
      var comp3 = Math.sin(phi);
      var comp4 = Math.cos(phi);

      var xcood = comp4 * comp1;
      var ycoord = comp2;
      var zcoord = comp3 * comp1;
      var utex = 1 - j / nstacks;
      var vtex = 1 - i / nslices;

      spVerts.push(radius * xcood, radius * ycoord, radius * zcoord);
      spNormals.push(xcood, ycoord, zcoord);
      spTexCoords.push(utex, vtex);
    }
  }

  // now compute the indices here
  for (var i = 0; i < nslices; i++) {
    for (var j = 0; j < nstacks; j++) {
      var id1 = i * (nstacks + 1) + j;
      var id2 = id1 + nstacks + 1;

      spIndicies.push(id1, id2, id1 + 1);
      spIndicies.push(id2, id2 + 1, id1 + 1);
    }
  }


  for (i = 0; i < nslices; i++) {
    spVerts.push(0);
    spVerts.push(radius);
    spVerts.push(0);

    spNormals.push(0);
    spNormals.push(1.0);
    spNormals.push(0);
  }

  // setup the connectivity and indices
  for (j = 0; j < nstacks - 1; j++)
    for (i = 0; i <= nslices; i++) {
      var mi = i % nslices;
      var mi2 = (i + 1) % nslices;
      var idx = (j + 1) * nslices + mi;
      var idx2 = j * nslices + mi;
      var idx3 = j * nslices + mi2;
      var idx4 = (j + 1) * nslices + mi;
      var idx5 = j * nslices + mi2;
      var idx6 = (j + 1) * nslices + mi2;

      spIndicies.push(idx);
      spIndicies.push(idx2);
      spIndicies.push(idx3);
      spIndicies.push(idx4);
      spIndicies.push(idx5);
      spIndicies.push(idx6);
    }
  }
function initSphereBuffer() {
  var nslices = 50;
  var nstacks = 50;
  var radius = 1.0;

  initSphere(nslices, nstacks, radius);

  // buffer for vertices
  spBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, spBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spVerts), gl.STATIC_DRAW);
  spBuf.itemSize = 3;
  spBuf.numItems = spVerts.length / 3;

  // buffer for indices
  spIndexBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, spIndexBuf);
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint32Array(spIndicies),
    gl.STATIC_DRAW
  );
  spIndexBuf.itemsize = 1;
  spIndexBuf.numItems = spIndicies.length;

  // buffer for normals
  spNormalBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, spNormalBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spNormals), gl.STATIC_DRAW);
  spNormalBuf.itemSize = 3;
  spNormalBuf.numItems = spNormals.length / 3;

  // buffer for texture coordinates
  spTexBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, spTexBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spTexCoords), gl.STATIC_DRAW);
  spTexBuf.itemSize = 2;
  spTexBuf.numItems = spTexCoords.length / 2;
}

function drawSphere(color, reflection) {
  if (aPositionLocation >= 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, spBuf);
    gl.vertexAttribPointer(aPositionLocation, spBuf.itemSize, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(aPositionLocation);
  }

  if (aTexCoordLocation >= 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, spTexBuf);
    gl.vertexAttribPointer(aTexCoordLocation, spTexBuf.itemSize, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(aTexCoordLocation);
  }

  if (aNormalLocation >= 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, spNormalBuf);
    gl.vertexAttribPointer(aNormalLocation, spNormalBuf.itemSize, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(aNormalLocation);
  }

  // indices
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, spIndexBuf);

  // Set shading and reflection using the current program's uniforms
  var currentProgram = gl.getParameter(gl.CURRENT_PROGRAM);
  var uM = gl.getUniformLocation(currentProgram, "uMMatrix");
  var uV = gl.getUniformLocation(currentProgram, "uVMatrix");
  var uP = gl.getUniformLocation(currentProgram, "uPMatrix");
  var uEye = gl.getUniformLocation(currentProgram, "uEyePos");
  var uCube = gl.getUniformLocation(currentProgram, "cubeMap");
  var uDiffColor = gl.getUniformLocation(currentProgram, "uDiffuseColor");
  var uShinyAny = gl.getUniformLocation(currentProgram, "uShiny");
  var uShininessAny = gl.getUniformLocation(currentProgram, "uShininess");

  if (uM) gl.uniformMatrix4fv(uM, false, mMatrix);
  if (uV) gl.uniformMatrix4fv(uV, false, vMatrix);
  if (uP) gl.uniformMatrix4fv(uP, false, pMatrix);
  if (uEye) gl.uniform3fv(uEye, eyePos);
  // Note: do not bind cube map here; texture program uses unit 1 already
  if (uDiffColor) gl.uniform4fv(uDiffColor, color);
  if (typeof reflection === 'number') {
    if (uShinyAny) gl.uniform1f(uShinyAny, reflection);
    if (uShininessAny) gl.uniform1f(uShininessAny, reflection);
  }

  gl.drawElements(gl.TRIANGLES, spIndexBuf.numItems, gl.UNSIGNED_INT, 0);
}


function handleTextureLoaded(texture) {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1); // use it to flip Y if needed
  gl.texImage2D(
    gl.TEXTURE_2D, // 2D texture
    0, // mipmap level
    gl.RGBA, // internal format
    gl.RGBA, // format
    gl.UNSIGNED_BYTE, // type of data
    texture.image // array or <img>
  );
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR
  );
  drawScene();
}

//////////////////////////////////////////////////////////////////////
//The main drawing routine
function drawScene() {
  if (animation) {
    window.cancelAnimationFrame(animation);
  }
  var animate = function () {

  zAngle+=0.2;
  eyePos[0] = distance_from_y*Math.cos(degToRad(zAngle));
  eyePos[2] = distance_from_y*Math.sin(degToRad(zAngle));
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0, 0, gl.viewportWidth, gl.viewportHeight);
  gl.clearColor(0.9, 0.9, 0.9, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  shaderProgram = initShaders(vertexShaderCodeforTexture,fragShaderCodeforTexture);
  gl.useProgram(shaderProgram);
  gl.depthMask(false); 
  aPositionLocation = gl.getAttribLocation(shaderProgram, "aPosition");
  aTexCoordLocation = gl.getAttribLocation(shaderProgram, "aTexCoords");
  aNormalLocation = gl.getAttribLocation(shaderProgram, "aNormal");
  uMMatrixLocation = gl.getUniformLocation(shaderProgram, "uMMatrix");
  uVMatrixLocation = gl.getUniformLocation(shaderProgram, "uVMatrix");
  uPMatrixLocation = gl.getUniformLocation(shaderProgram, "uPMatrix");
  var uDisableLightingLocation = gl.getUniformLocation(shaderProgram, "uDisableLighting");

  mat4.identity(mMatrix);
  mat4.scale(mMatrix, mMatrix, [5.0, 5.0, 5.0]); 

  gl.uniformMatrix4fv(uMMatrixLocation, false, mMatrix);
  mat4.identity(vMatrix);
  vMatrix = mat4.rotate(vMatrix, degToRad(yAngle), [1, 0, 0]);
  vMatrix = mat4.rotate(vMatrix, degToRad(zAngle), [0, 1, 0]);
  var aspect = gl.viewportWidth / gl.viewportHeight;
  mat4.identity(pMatrix);
  mat4.perspective(60, aspect, 0.01, 1000, pMatrix);
  if (uVMatrixLocation) gl.uniformMatrix4fv(uVMatrixLocation, false, vMatrix);
  if (uPMatrixLocation) gl.uniformMatrix4fv(uPMatrixLocation, false, pMatrix);

  gl.uniform1i(gl.getUniformLocation(shaderProgram, "uIsSkybox"), 1);
  const skyboxCubeMapLoc = gl.getUniformLocation(shaderProgram, "cubeMap");
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeMapTexture);
  gl.uniform1i(skyboxCubeMapLoc, 1);

  // Bind skybox position buffer
  gl.bindBuffer(gl.ARRAY_BUFFER, skyboxBuf);
  gl.vertexAttribPointer(aPositionLocation, 3, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(aPositionLocation);

  if (aTexCoordLocation >= 0) {
    gl.disableVertexAttribArray(aTexCoordLocation);
  }
  
  if (aNormalLocation >= 0) {
    gl.disableVertexAttribArray(aNormalLocation);
  }
  
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, skyboxIndexBuf);
  // Ensure depth test allows fragments at depth == 1.0
  var prevDepthFunc = gl.getParameter(gl.DEPTH_FUNC);
  gl.depthFunc(gl.LEQUAL);
  // Draw the skybox cube
  gl.drawElements(gl.TRIANGLES, skyboxIndexBuf.numItems, gl.UNSIGNED_SHORT, 0);
  // Restore depth func
  gl.depthFunc(prevDepthFunc || gl.LESS);
  gl.depthMask(true);
  var aspectScene = gl.viewportWidth / gl.viewportHeight; // Use the correct aspect ratio
  mat4.identity(pMatrix);
  mat4.perspective(60, aspectScene, 0.01, 1000, pMatrix); 
  mat4.identity(vMatrix);
  vMatrix = mat4.lookAt(eyePos, [0, 0, 0], [0, 1, 0], vMatrix);
  mat4.rotate(vMatrix, vMatrix, degToRad(yAngle), [1, 0, 0]); 
  shaderProgram = initShaders(vertexShaderCodeforReflection,fragShaderCodeforReflection);
  gl.useProgram(shaderProgram);


  //get locations of attributes declared in the vertex shader
  aPositionLocation = gl.getAttribLocation(shaderProgram, "aPosition");
  aNormalLocation = gl.getAttribLocation(shaderProgram, "aNormal");
  uMMatrixLocation = gl.getUniformLocation(shaderProgram, "uMMatrix");
  uPMatrixLocation = gl.getUniformLocation(shaderProgram, "uPMatrix");
  uVMatrixLocation = gl.getUniformLocation(shaderProgram, "uVMatrix");
  uDiffuseTermLocation = gl.getUniformLocation(shaderProgram, "diffuseTerm");
  uEyePosLocation = gl.getUniformLocation(shaderProgram, "uEyePos");
  gl.uniform3fv(gl.getUniformLocation(shaderProgram, "uAmbientColor"), uAmbientColor);
  gl.uniform3fv(gl.getUniformLocation(shaderProgram, "uLightColor"),uLightColor); // white highlights
  gl.uniform1f(gl.getUniformLocation(shaderProgram, "uShininess"), uShininess);
  gl.uniform3fv(gl.getUniformLocation(shaderProgram, "uLightPos"), uLightPos);
  gl.uniform3fv(gl.getUniformLocation(shaderProgram, "uLightColor"),uLightColor);
  gl.uniform3fv(uEyePosLocation, eyePos);
  uCubeMapLocation = gl.getUniformLocation(shaderProgram, "cubeMap");
  uDiffuseColorLocation = gl.getUniformLocation(shaderProgram, "uDiffuseColor");
  uShinyLocation = gl.getUniformLocation(shaderProgram, "uShiny");
  //enable the attribute arrays
  gl.enableVertexAttribArray(aPositionLocation);
  gl.enableVertexAttribArray(aNormalLocation);
  //set up the model matrix
  mat4.identity(mMatrix);
  // set up the view matrix, multiply into the modelview matrix
  mat4.identity(vMatrix);
  vMatrix = mat4.lookAt(eyePos, [0, 0, 0], [0, 1, 0], vMatrix);
  //set up projection matrix
  mat4.identity(pMatrix);
  mat4.perspective(60, 1.0, 0.01, 1000, pMatrix);
  if (uVMatrixLocation) gl.uniformMatrix4fv(uVMatrixLocation, false, vMatrix);
if (uPMatrixLocation) gl.uniformMatrix4fv(uPMatrixLocation, false, pMatrix);

  //draw teapot

 pushMatrix(matrixStack, mMatrix);
  color = [0.6, 0.6, 0.6, 1.0];
  mMatrix = mat4.scale(mMatrix, [0.18, 0.2, 0.2]);
  mMatrix = mat4.translate(mMatrix, [0, 4, 0]);
  drawTeapot(color,0.8);
  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.0, 0.0, 0.2, 1];
  mMatrix = mat4.scale(mMatrix, [0.5, 0.5, 0.5]);
  mMatrix = mat4.translate(mMatrix,[4.8, -0.2, 4.8]);
  drawSphere(color,10);
  mMatrix = popMatrix(matrixStack);

// --- refraction shader program ---
shaderProgram = initShaders(vertexShaderCodeforRefraction, fragShaderCodeforRefraction);
gl.useProgram(shaderProgram);

// attribute/uniform locations for refraction program
  aPositionLocation = gl.getAttribLocation(shaderProgram, "aPosition");
  aNormalLocation   = gl.getAttribLocation(shaderProgram, "aNormal");
  aTexCoordLocation = gl.getAttribLocation(shaderProgram, "aTexCoord"); // optional; OK if -1
  uMMatrixLocation  = gl.getUniformLocation(shaderProgram, "uMMatrix");
  uPMatrixLocation  = gl.getUniformLocation(shaderProgram, "uPMatrix");
  uVMatrixLocation  = gl.getUniformLocation(shaderProgram, "uVMatrix");
  uCubeMapLocation  = gl.getUniformLocation(shaderProgram, "cubeMap");
  var uEyePosLoc     = gl.getUniformLocation(shaderProgram, "uEyePos");
  var uEtaLoc        = gl.getUniformLocation(shaderProgram, "eta");

// set eta
const eta = 0.5;
if (uEtaLoc) gl.uniform1f(uEtaLoc, eta);
if (uEyePosLoc) gl.uniform3fv(uEyePosLoc, eyePos);

if (aPositionLocation >= 0) gl.enableVertexAttribArray(aPositionLocation);
if (aNormalLocation >= 0)   gl.enableVertexAttribArray(aNormalLocation);
if (aTexCoordLocation >= 0) gl.enableVertexAttribArray(aTexCoordLocation);

pushMatrix(matrixStack, mMatrix);
// Setup buffers for the CUBE using the current refraction shader locations
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.vertexAttribPointer(aPositionLocation,buf.itemSize,gl.FLOAT,false,0,0);
gl.bindBuffer(gl.ARRAY_BUFFER, cubeNormalBuf);
gl.vertexAttribPointer(aNormalLocation, cubeNormalBuf.itemSize, gl.FLOAT,false,  0, 0);

gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuf);
mMatrix = mat4.scale(mMatrix, [1, 3.5, 0.3]);
mMatrix = mat4.translate(mMatrix, [-3.5, 0, 0]);

gl.uniformMatrix4fv(uMMatrixLocation, false, mMatrix);
gl.uniformMatrix4fv(uVMatrixLocation, false, vMatrix);
gl.uniformMatrix4fv(uPMatrixLocation, false, pMatrix);
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeMapTexture);
gl.uniform1i(uCubeMapLocation, 0);

// Draw the cube
gl.drawElements(gl.TRIANGLES, indexBuf.numItems, gl.UNSIGNED_SHORT, 0);

mMatrix = popMatrix(matrixStack);

 shaderProgram = initShaders(vertexShaderCodeforTexture,fragShaderCodeforTexture);
  gl.useProgram(shaderProgram);
  aPositionLocation = gl.getAttribLocation(shaderProgram, "aPosition");
  aTexCoordLocation = gl.getAttribLocation(shaderProgram, "aTexCoords");
  aNormalLocation = gl.getAttribLocation(shaderProgram, "aNormal");

  uMMatrixLocation = gl.getUniformLocation(shaderProgram, "uMMatrix");
  uPMatrixLocation = gl.getUniformLocation(shaderProgram, "uPMatrix");
  uVMatrixLocation = gl.getUniformLocation(shaderProgram, "uVMatrix");
  uEyePosLocation = gl.getUniformLocation(shaderProgram, "uEyePos");

  //texture locations in shader
  uTextureLocation1 = gl.getUniformLocation(shaderProgram, "imageTexture");
  uCubeMapLocation = gl.getUniformLocation(shaderProgram, "cubeMap");
  gl.uniform3fv(gl.getUniformLocation(shaderProgram, "uAmbientColor"), [0.8,0.8,0.8]);
  gl.uniform3fv(gl.getUniformLocation(shaderProgram, "uLightColor"),uLightColor); // white highlights
  gl.uniform1f(gl.getUniformLocation(shaderProgram, "uShininess"), uShininess);
  gl.uniform3fv(gl.getUniformLocation(shaderProgram, "uLightPos"), uLightPos);
  gl.uniform3fv(gl.getUniformLocation(shaderProgram, "uLightColor"),uLightColor);
  gl.uniform1i(gl.getUniformLocation(shaderProgram, "uIsSkybox"), 0);
  gl.uniform1i(gl.getUniformLocation(shaderProgram, "imageTexture"), 1);
  var uDisableLightingLocation = gl.getUniformLocation(shaderProgram, "uDisableLighting");
  if (uDisableLightingLocation) gl.uniform1i(uDisableLightingLocation, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeMapTexture);
  if (uCubeMapLocation) gl.uniform1i(uCubeMapLocation, 1);
  //enable the attribute arrays
  gl.enableVertexAttribArray(aPositionLocation);
  gl.enableVertexAttribArray(aTexCoordLocation);
  gl.enableVertexAttribArray(aNormalLocation);

  pushMatrix(matrixStack, mMatrix);
  color = [1.0, 1.0, 0.0, 1.0];
  mMatrix = mat4.scale(mMatrix, [1, 1, 1]);
  mMatrix = mat4.translate(mMatrix, [0, 0.3, 3.5]);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, earthTexture);
  gl.uniform1i(uTextureLocation1, 0);
  drawSphere(color);

  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  color = [0.0, 0.0, 0.0, 1.0];
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, woodTexture);
  gl.uniform1i(uTextureLocation1, 0);
  mMatrix = mat4.scale(mMatrix, [7, 0.3, 5]);
  mMatrix = mat4.translate(mMatrix, [0, -3, 0]);
  if (uDisableLightingLocation) gl.uniform1i(uDisableLightingLocation, 1);
  drawSphere(color);
  gl.drawElements(gl.TRIANGLES, spIndexBuf.numItems, gl.UNSIGNED_INT, 0);

  mMatrix = popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, woodTexture);
  gl.uniform1i(uTextureLocation1, 0);
  mMatrix = mat4.scale(mMatrix, [0.5, 8,0.5] );
  mMatrix = mat4.translate(mMatrix, [6.5,-0.6,-0.5]);
  drawCube(color);
  mMatrix=popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, woodTexture);
  gl.uniform1i(uTextureLocation1, 0);
  mMatrix = mat4.scale(mMatrix, [0.5, 8, 0.5] );
  mMatrix = mat4.translate(mMatrix, [8.5,-0.6,0.5]);
  drawCube(color);
  mMatrix=popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, woodTexture);
  gl.uniform1i(uTextureLocation1, 0);
  mMatrix = mat4.scale(mMatrix,[0.5, 8, 0.5] );
  mMatrix = mat4.translate(mMatrix, [-8.5,-0.6,0.5]);
  drawCube(color);
  mMatrix=popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  gl.activeTexture(gl.TEXTURE0); // set texture unit 0 to use
  gl.bindTexture(gl.TEXTURE_2D, woodTexture); // bind the texture object to the texture unit
  gl.uniform1i(uTextureLocation1, 0);
  mMatrix = mat4.scale(mMatrix, [0.5, 8,0.5 ] );
  mMatrix = mat4.translate(mMatrix, [-6.5,-0.6,-0.5]);
  drawCube(color);
  mMatrix=popMatrix(matrixStack);

  pushMatrix(matrixStack, mMatrix);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, netTexture);
  gl.uniform1i(uTextureLocation1, 0);
  mMatrix = mat4.scale(mMatrix, [1.2, 1.2, 1.2] );
  mMatrix = mat4.translate(mMatrix, [2, 0, 2]);
  drawCube(color);
  mMatrix=popMatrix(matrixStack);
animation = window.requestAnimationFrame(animate);  
  };
  animate();
}

// This is the entry point from the html
function webGLStart() {
  canvas = document.getElementById("simpleLoadObjMesh");

  if (!initGL(canvas)) {
    return; // Exit if WebGL initialization failed
  }
  
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  
  //initialize buffers for the square
  initTeapot();
  initCubeMap();
  initCubeBuffer();
  initSkyboxBuffer();
  initSphereBuffer();
  earthTexture = initTextures('earthmap.jpg');
  woodTexture = initTextures('wood_texture.jpg');
  netTexture = initTextures('fence_alpha.png');
}
