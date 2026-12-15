// Standalone Three.js WebGL shader adapter. Also shipped in the studio ZIP.
// _WIND (normalised RGBA8) = base-to-tip weight, phase, flexibility, span in metres.
import * as T from 'three'

function assignVec3(target, source) {
  if (!source) return
  if (Array.isArray(source)) {
    const x = Number(source[0]),
      y = Number(source[1]),
      z = Number(source[2])
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) target.set(x, y, z)
    return
  }
  const x = Number(source.x),
    y = Number(source.y),
    z = Number(source.z)
  if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) target.set(x, y, z)
}

export function windUniforms() {
  const clock = { value: 0 },
    force = { value: 0 },
    breeze = { value: new T.Vector2(1, 0) },
    flutter = { value: 1 },
    flutterHz = { value: 0 },
    period = { value: 0 },
    uContactPos = { value: new T.Vector3(0, -1000, 0) },
    uContactVel = { value: new T.Vector3(0, 0, 0) },
    uContactRadius = { value: 1.5 },
    uContactStrength = { value: 0 }

  function setContact(pos, vel, radius = 1.5, strength = 1) {
    if (pos) assignVec3(uContactPos.value, pos)
    if (vel) assignVec3(uContactVel.value, vel)
    else if (vel === null) uContactVel.value.set(0, 0, 0)
    if (Number.isFinite(radius)) uContactRadius.value = Math.max(0.05, radius)
    if (Number.isFinite(strength)) uContactStrength.value = Math.max(0, strength)
  }

  function clearContact() {
    uContactStrength.value = 0
    uContactVel.value.set(0, 0, 0)
  }

  return {
    clock,
    force,
    breeze,
    flutter,
    flutterHz,
    period,
    uContactPos,
    uContactVel,
    uContactRadius,
    uContactStrength,
    setContact,
    clearContact,
    update(
      seconds,
      strength = 0.5,
      {
        direction = 0,
        speed = 1,
        flutter: amount = 1,
        flutterHz: hz = 0,
        loopSeconds = 0,
        contact,
        contactOnly = false,
      } = {},
    ) {
      if (contact !== undefined) {
        if (contact === null) clearContact()
        else setContact(contact.pos, contact.vel, contact.radius, contact.strength)
      }
      if (contactOnly) return
      if (
        ![seconds, strength, direction, speed, amount, hz, loopSeconds].every(Number.isFinite) ||
        loopSeconds < 0 ||
        hz < 0 ||
        hz > 12 ||
        strength < 0 ||
        strength > 2 ||
        amount < 0 ||
        amount > 2 ||
        speed < 0 ||
        speed > 4
      )
        throw RangeError('Invalid wind settings')
      const a = (direction * Math.PI) / 180
      clock.value = seconds * speed
      period.value = loopSeconds * speed
      force.value = strength
      breeze.value.set(Math.cos(a), Math.sin(a))
      flutter.value = amount
      flutterHz.value = hz
    },
  }
}

export function windShader(material, state, height, attribute = '', sway = true) {
  const original = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-treewind-contact-' + attribute + '-' + sway
  const fallbackPos = { value: new T.Vector3(0, -1000, 0) }
  const fallbackVel = { value: new T.Vector3(0, 0, 0) }
  const fallbackRadius = { value: 1.5 }
  const fallbackStrength = { value: 0 }
  material.onBeforeCompile = function (shader, renderer) {
    original.call(this, shader, renderer)
    Object.assign(shader.uniforms, {
      tgTime: state.clock,
      tgPeriod: state.period,
      tgStrength: state.force,
      tgFlutter: state.flutter,
      tgFlutterHz: state.flutterHz,
      tgBreeze: state.breeze,
      tgHeight: height,
      uContactPos: state.uContactPos ?? fallbackPos,
      uContactVel: state.uContactVel ?? fallbackVel,
      uContactRadius: state.uContactRadius ?? fallbackRadius,
      uContactStrength: state.uContactStrength ?? fallbackStrength,
    })
    shader.vertexShader =
      `
      uniform float tgTime,tgStrength,tgFlutter,tgHeight,tgFlutterHz;
      uniform vec2 tgBreeze;
      uniform float tgPeriod;
      uniform vec3 uContactPos;
      uniform vec3 uContactVel;
      uniform float uContactRadius;
      uniform float uContactStrength;
      // A sprite loop needs whole cycles of each oscillator, including the
      // secondary flutter harmonic. Ordinary viewport wind stays continuous.
      float tgAngle(float rate){
        if(tgPeriod <= 0.)return tgTime*rate;
        float cycles=max(1.,floor(.5+tgPeriod*rate/6.28318530718));
        return fract(tgTime/tgPeriod)*6.28318530718*cycles;
      }
      ${attribute ? 'attribute vec4 ' + attribute + ';' : ''}
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      if(tgStrength>0.){
        vec2 tgWind=tgBreeze;
        float tgOffset=dot(modelMatrix[3].xz,vec2(.21,.33));
        #ifdef USE_INSTANCING
          tgOffset+=dot(instanceMatrix[3].xz,vec2(.21,.33));
          tgWind=vec2(dot(tgBreeze,normalize(instanceMatrix[0].xz)),dot(tgBreeze,normalize(instanceMatrix[2].xz)));
        #endif
        float tgGust=sin(tgAngle(1.72)+tgOffset+dot(position.xz,vec2(.35,.22)));
        ${
          sway
            ? `
          float tgWeight=clamp(position.y/max(.001,tgHeight),0.,1.);
          float tgSway=tgStrength*tgWeight*tgWeight*min(1.,tgHeight*.55);
          transformed.xz+=tgWind*tgSway*(.084+.112*tgGust+.047*sin(tgAngle(2.45)+position.y+tgOffset));
        `
            : ''
        }
        ${
          attribute
            ? `
          vec4 tgLeaf=${attribute};
          float tgPhase=6.283185*tgLeaf.y+tgOffset;
          float tgRate=tgFlutterHz>0.?6.283185*tgFlutterHz:(8.+tgLeaf.z*7.);
          float tgT=tgAngle(tgRate)+tgPhase;
          float tgTip=tgLeaf.x*tgLeaf.x*tgLeaf.w*tgStrength*tgFlutter*(.055+.13*tgLeaf.z);
          float tgWave=sin(tgT)+.34*sin(tgAngle(tgRate*1.71)+2.71*tgPhase);
          transformed+=tgTip*(.78+.27*tgGust)*(normal*tgWave+vec3(tgWind.x,.35,tgWind.y)*.48*cos(tgT));
        `
            : ''
        }
      }
      if(uContactStrength>0.0001){
        vec4 tgCWorld4=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          tgCWorld4=instanceMatrix*tgCWorld4;
        #endif
        tgCWorld4=modelMatrix*tgCWorld4;
        vec3 tgCWorld=tgCWorld4.xyz;
        vec3 tgCDiff=tgCWorld-uContactPos;
        // Vertical capsule segment span around uContactPos matches a standing character
        // while keeping high canopy untouched when walking near the base.
        float tgCVert=max(0.,abs(tgCDiff.y)-0.55);
        float tgCDist=length(vec3(tgCDiff.x,tgCVert*0.85,tgCDiff.z));
        float tgCRad=max(0.05,uContactRadius);
        if(tgCDist<tgCRad){
          float tgCT=1.-tgCDist/tgCRad;
          float tgCFalloff=tgCT*tgCT*(3.-2.*tgCT);
          float tgCHorizLen=length(tgCDiff.xz);
          vec3 tgCRadial=tgCHorizLen>1e-4?vec3(tgCDiff.x/tgCHorizLen,0.,tgCDiff.z/tgCHorizLen):vec3(1.,0.,0.);
          float tgCHNorm=clamp(position.y/max(0.001,tgHeight),0.,1.);
          ${
            attribute
              ? `
            vec4 tgCLeaf=${attribute};
            float tgCPin=smoothstep(0.,max(0.02,min(0.18,tgHeight*0.10)),position.y);
            float tgCFlex=tgCPin*(0.58+0.52*tgCLeaf.x)*(0.76+0.44*tgCLeaf.z);
            float tgCRustle=sin(tgCLeaf.y*19.7+dot(tgCWorld.xz,vec2(4.1,3.3)))*min(0.28,length(uContactVel)*0.09);
            vec3 tgCPush=(tgCRadial*0.76+uContactVel*0.64+vec3(-tgCRadial.z,0.35,tgCRadial.x)*tgCRustle)*(tgCFalloff*uContactStrength*tgCFlex);
          `
              : `
            float tgCPin=smoothstep(0.,max(0.03,min(0.28,tgHeight*0.16)),position.y);
            float tgCSizeFlex=mix(1.,0.10,smoothstep(2.4,9.5,tgHeight));
            float tgCOutreach=smoothstep(0.35,max(1.2,tgHeight*0.15),length(position.xz));
            float tgCFlex=tgCPin*clamp(tgCSizeFlex*(0.28+0.72*tgCHNorm)+tgCOutreach*0.58*(0.35+0.65*tgCHNorm),0.,1.);
            vec3 tgCPush=(tgCRadial*0.62+uContactVel*0.52)*(tgCFalloff*uContactStrength*tgCFlex);
          `
          }
          float tgCMax=min(tgCRad*0.95,max(0.32,tgHeight*0.48));
          float tgCPushLen=length(tgCPush);
          if(tgCPushLen>tgCMax) tgCPush*=tgCMax/tgCPushLen;
          // Arc-length preservation: branches & stems bow subtly downward as they bend sideways.
          tgCPush.y-=min(0.36,dot(tgCPush.xz,tgCPush.xz)*0.24/max(0.35,tgCRad));
          #ifdef USE_INSTANCING
            mat3 tgCBasis=mat3(modelMatrix)*mat3(instanceMatrix);
          #else
            mat3 tgCBasis=mat3(modelMatrix);
          #endif
          vec3 tgCLocal=vec3(
            dot(tgCPush,tgCBasis[0])/max(1e-6,dot(tgCBasis[0],tgCBasis[0])),
            dot(tgCPush,tgCBasis[1])/max(1e-6,dot(tgCBasis[1],tgCBasis[1])),
            dot(tgCPush,tgCBasis[2])/max(1e-6,dot(tgCBasis[2],tgCBasis[2]))
          );
          transformed+=tgCLocal;
        }
      }
    `,
      )
  }
  material.needsUpdate = true
  return () => {
    material.onBeforeCompile = original
    material.customProgramCacheKey = () => key
    material.needsUpdate = true
  }
}

export function windShadows(mesh, install) {
  mesh.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  mesh.customDistanceMaterial = new T.MeshDistanceMaterial()
  for (const mat of [mesh.customDepthMaterial, mesh.customDistanceMaterial]) {
    mat.map = mesh.material.map
    mat.alphaTest = mesh.material.alphaTest
    mat.side = mesh.material.side
    install(mat)
  }
}

// Use on a freshly loaded GLB. Skeletal meshes keep their own branch motion.
export function attachTreeWind(
  root,
  { height = new T.Box3().setFromObject(root).getSize(new T.Vector3()).y } = {},
) {
  const state = windUniforms(),
    undo = []
  root.traverse((mesh) => {
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    const attributes = mesh.geometry.attributes
    const attribute = attributes._wind ? '_wind' : attributes.wind ? 'wind' : ''
    if (mesh.isSkinnedMesh && !attribute) return
    const original = mesh.material,
      depth = mesh.customDepthMaterial,
      distance = mesh.customDistanceMaterial
    const material = (mesh.material = original.clone())
    const install = (m) => windShader(m, state, { value: height }, attribute, !mesh.isSkinnedMesh)
    install(material)
    windShadows(mesh, install)
    undo.push(() => {
      material.dispose()
      mesh.customDepthMaterial.dispose()
      mesh.customDistanceMaterial.dispose()
      mesh.material = original
      mesh.customDepthMaterial = depth
      mesh.customDistanceMaterial = distance
    })
  })
  return {
    update: state.update,
    setContact: state.setContact,
    clearContact: state.clearContact,
    dispose() {
      for (const restore of undo.splice(0)) restore()
    },
  }
}
