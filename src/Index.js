import * as glMatrix from "gl-matrix";
import RAPIER from "@dimforge/rapier3d-simd-compat";

export class BaseOgg {
    static async load(url) {
        let request = await fetch(url);
        let arraybuffer = await request.arrayBuffer();
        let buffer = await window.core.audio.context.decodeAudioData(arraybuffer);
        let ogg = {};
        ogg.buffer = buffer;
        return ogg;
    }
}
export class BaseGlb {
    static async load(url) {
        let request = await fetch(url);
        let arraybuffer = await request.arrayBuffer();
        let decoder = new TextDecoder();
        let length = new Uint32Array(arraybuffer.slice(8, 12))[0];
        let jsonlength = new Uint32Array(arraybuffer.slice(12, 16))[0];
        let jsondata = JSON.parse(decoder.decode(arraybuffer.slice(20, jsonlength + 20)));
        let binarydata = arraybuffer.slice(jsonlength + 28, length);
        let gltf = jsondata;
        let binary = binarydata;

        gltf.animationindex = 0;
        gltf.animationloop = true;

        if (gltf.hasOwnProperty("nodes")) {
            gltf.nodes.forEach((node, nodeindex) => {
                node.translation = node.translation === undefined ? glMatrix.vec3.fromValues(0.0, 0.0, 0.0) : glMatrix.vec3.fromValues(node.translation[0], node.translation[1], node.translation[2]);
                node.rotation = node.rotation === undefined ? glMatrix.quat.fromValues(0.0, 0.0, 0.0, 1.0) : glMatrix.quat.fromValues(node.rotation[0], node.rotation[1], node.rotation[2], node.rotation[3]);
                node.scale = node.scale === undefined ? glMatrix.vec3.fromValues(1.0, 1.0, 1.0) : glMatrix.vec3.fromValues(node.scale[0], node.scale[1], node.scale[2]);
                node.matrix = glMatrix.mat4.create();
                node.worldmatrix = glMatrix.mat4.create();
                node.inversematrix = glMatrix.mat4.create();
                node.normalmatrix = glMatrix.mat4.create();
                glMatrix.mat4.fromRotationTranslationScale(node.matrix, node.rotation, node.translation, node.scale);
                if (node.hasOwnProperty("skin") && node.hasOwnProperty("mesh")) {
                    gltf.skinroot = gltf.scenes[gltf.scene].nodes[0];
                    gltf.meshroot = nodeindex;
                }
            })
        }
        if (gltf.scenes[gltf.scene].hasOwnProperty("nodes")) {
            gltf.scenes[gltf.scene].nodes.forEach((nodeindex) => {
                let parentnode = gltf.nodes[nodeindex];
                if (parentnode.hasOwnProperty("children")) {
                    parentnode.children.forEach((childindex) => {
                        let childnode = gltf.nodes[childindex];
                        if (childnode.hasOwnProperty("skin")) {
                            let skinnode = gltf.skins[childnode.skin];
                            let is = 16;
                            let ix = 0;
                            let iy = is;
                            skinnode.inverses = new Array();
                            let inversebindmatrices = new Float32Array(binary, gltf.bufferViews[gltf.accessors[skinnode.inverseBindMatrices].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[skinnode.inverseBindMatrices].bufferView].byteLength / Float32Array.BYTES_PER_ELEMENT);
                            for (let i = 0; i < inversebindmatrices.length / is; i++) {
                                skinnode.inverses.push(inversebindmatrices.slice(ix, iy));
                                ix += is;
                                iy += is;
                            }

                            let skin_texture_width = Math.ceil(Math.sqrt(skinnode.joints.length * 8));
                            let skin_texture_data = new Float32Array(Math.pow(skin_texture_width, 2) * 4);


                            let mainnode = gltf.nodes[gltf.meshroot];
                            let i = 0;
                            skinnode.joints.forEach((jointindex) => {
                                let jointnode = gltf.nodes[jointindex];
                                let jointmatrix = glMatrix.mat4.clone(jointnode.worldmatrix);

                                let inversematrix = skinnode.inverses[i];
                                glMatrix.mat4.mul(jointmatrix, jointmatrix, inversematrix);
                                glMatrix.mat4.mul(jointmatrix, mainnode.inversematrix, jointmatrix);

                                let normalmatrix = glMatrix.mat4.create();
                                glMatrix.mat4.invert(normalmatrix, jointmatrix);
                                glMatrix.mat4.transpose(normalmatrix, normalmatrix);

                                skin_texture_data.set(jointmatrix, i * 32);
                                skin_texture_data.set(normalmatrix, i * 32 + 16);
                                ++i;
                            })

                            skinnode.skin_joint_texture = window.core.graphics3d.context.createTexture();
                            window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, skinnode.skin_joint_texture);
                            window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_WRAP_S, window.core.graphics3d.context.CLAMP_TO_EDGE);
                            window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_WRAP_T, window.core.graphics3d.context.CLAMP_TO_EDGE);
                            window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_WRAP_R, window.core.graphics3d.context.CLAMP_TO_EDGE);
                            window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_MIN_FILTER, window.core.graphics3d.context.NEAREST);
                            window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_MAG_FILTER, window.core.graphics3d.context.NEAREST);
                            window.core.graphics3d.context.texImage2D(window.core.graphics3d.context.TEXTURE_2D, 0, window.core.graphics3d.context.RGBA32F, skin_texture_width, skin_texture_width, 0, window.core.graphics3d.context.RGBA, window.core.graphics3d.context.FLOAT, skin_texture_data);
                            window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, null);
                        }
                        if (childnode.hasOwnProperty("mesh")) {
                            let meshnode = gltf.meshes[childnode.mesh];
                            let attributecount = 0;
                            meshnode.vertexarray = window.core.graphics3d.context.createVertexArray();
                            window.core.graphics3d.context.bindVertexArray(meshnode.vertexarray);
                            if (meshnode.primitives[0].attributes.hasOwnProperty("POSITION")) {
                                let buffersource = new Float32Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.POSITION].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.POSITION].bufferView].byteLength / Float32Array.BYTES_PER_ELEMENT);
                                meshnode.positionbuffer = window.core.graphics3d.context.createBuffer();
                                window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.positionbuffer);
                                window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                                window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                                window.core.graphics3d.context.vertexAttribPointer(attributecount, 3, window.core.graphics3d.context.FLOAT, true, 0, 0);
                                attributecount++;
                            }
                            if (meshnode.primitives[0].attributes.hasOwnProperty("NORMAL")) {
                                let buffersource = new Float32Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.NORMAL].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.NORMAL].bufferView].byteLength / Float32Array.BYTES_PER_ELEMENT);
                                meshnode.normalbuffer = window.core.graphics3d.context.createBuffer();
                                window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.normalbuffer);
                                window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                                window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                                window.core.graphics3d.context.vertexAttribPointer(attributecount, 3, window.core.graphics3d.context.FLOAT, true, 0, 0);
                                attributecount++;
                            }
                            if (meshnode.primitives[0].attributes.hasOwnProperty("COLOR_0")) {
                                let buffersource = new Uint16Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.COLOR_0].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.COLOR_0].bufferView].byteLength / Uint16Array.BYTES_PER_ELEMENT);
                                let colorvalues = new Array();
                                buffersource.forEach((value) => {
                                    let fvalue = value / 65535.0;
                                    colorvalues.push(fvalue);
                                })
                                buffersource = new Float32Array(colorvalues);
                                meshnode.albedobuffer = window.core.graphics3d.context.createBuffer();
                                window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.albedobuffer);
                                window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                                window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                                window.core.graphics3d.context.vertexAttribPointer(attributecount, 4, window.core.graphics3d.context.FLOAT, true, 0, 0);
                                attributecount++;
                            }
                            if (meshnode.primitives[0].attributes.hasOwnProperty("COLOR_1")) {
                                let buffersource = new Uint16Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.COLOR_1].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.COLOR_1].bufferView].byteLength / Uint16Array.BYTES_PER_ELEMENT);
                                let colorvalues = new Array();
                                buffersource.forEach((value) => {
                                    let fvalue = value / 65535.0;
                                    colorvalues.push(fvalue);
                                })
                                buffersource = new Float32Array(colorvalues);
                                meshnode.metallicbuffer = window.core.graphics3d.context.createBuffer();
                                window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.metallicbuffer);
                                window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                                window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                                window.core.graphics3d.context.vertexAttribPointer(attributecount, 4, window.core.graphics3d.context.FLOAT, true, 0, 0);
                                attributecount++;
                            }
                            if (meshnode.primitives[0].attributes.hasOwnProperty("JOINTS_0")) {
                                let buffersource = new Uint8Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.JOINTS_0].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.JOINTS_0].bufferView].byteLength / Uint8Array.BYTES_PER_ELEMENT);
                                meshnode.jointbuffer = window.core.graphics3d.context.createBuffer();
                                window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.jointbuffer);
                                window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, new Float32Array(buffersource), window.core.graphics3d.context.STATIC_DRAW);
                                window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                                window.core.graphics3d.context.vertexAttribPointer(attributecount, 4, window.core.graphics3d.context.FLOAT, true, 0, 0);
                                attributecount++;
                            }
                            if (meshnode.primitives[0].attributes.hasOwnProperty("WEIGHTS_0")) {
                                let buffersource = new Float32Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.WEIGHTS_0].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.WEIGHTS_0].bufferView].byteLength / Float32Array.BYTES_PER_ELEMENT);
                                meshnode.weightbuffer = window.core.graphics3d.context.createBuffer();
                                window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.weightbuffer);
                                window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                                window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                                window.core.graphics3d.context.vertexAttribPointer(attributecount, 4, window.core.graphics3d.context.FLOAT, true, 0, 0);
                                attributecount++;
                            }
                            if (meshnode.primitives[0].hasOwnProperty("indices")) {
                                let buffersource = new Uint16Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].indices].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].indices].bufferView].byteLength / Uint16Array.BYTES_PER_ELEMENT);
                                meshnode.indexbuffer = window.core.graphics3d.context.createBuffer();
                                window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ELEMENT_ARRAY_BUFFER, meshnode.indexbuffer);
                                window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ELEMENT_ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                                meshnode.indexcount = buffersource.length;
                            }
                            window.core.graphics3d.context.bindVertexArray(null);
                            delete meshnode.primitives;
                        }
                    })
                }
                if (parentnode.hasOwnProperty("mesh")) {
                    let meshnode = gltf.meshes[parentnode.mesh];
                    let attributecount = 0;
                    meshnode.vertexarray = window.core.graphics3d.context.createVertexArray();
                    window.core.graphics3d.context.bindVertexArray(meshnode.vertexarray);
                    if (meshnode.primitives[0].attributes.hasOwnProperty("POSITION")) {
                        let buffersource = new Float32Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.POSITION].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.POSITION].bufferView].byteLength / Float32Array.BYTES_PER_ELEMENT);
                        meshnode.positionbuffer = window.core.graphics3d.context.createBuffer();
                        window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.positionbuffer);
                        window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                        window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                        window.core.graphics3d.context.vertexAttribPointer(attributecount, 3, window.core.graphics3d.context.FLOAT, true, 0, 0);
                        attributecount++;
                    }
                    if (meshnode.primitives[0].attributes.hasOwnProperty("NORMAL")) {
                        let buffersource = new Float32Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.NORMAL].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.NORMAL].bufferView].byteLength / Float32Array.BYTES_PER_ELEMENT);
                        meshnode.normalbuffer = window.core.graphics3d.context.createBuffer();
                        window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.normalbuffer);
                        window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                        window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                        window.core.graphics3d.context.vertexAttribPointer(attributecount, 3, window.core.graphics3d.context.FLOAT, true, 0, 0);
                        attributecount++;
                    }
                    if (meshnode.primitives[0].attributes.hasOwnProperty("COLOR_0")) {
                        let buffersource = new Uint16Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.COLOR_0].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.COLOR_0].bufferView].byteLength / Uint16Array.BYTES_PER_ELEMENT);
                        let colorvalues = new Array();
                        buffersource.forEach((value) => {
                            let fvalue = value / 65535.0;
                            colorvalues.push(fvalue);
                        })
                        buffersource = new Float32Array(colorvalues);
                        meshnode.albedobuffer = window.core.graphics3d.context.createBuffer();
                        window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.albedobuffer);
                        window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                        window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                        window.core.graphics3d.context.vertexAttribPointer(attributecount, 4, window.core.graphics3d.context.FLOAT, true, 0, 0);
                        attributecount++;
                    }
                    if (meshnode.primitives[0].attributes.hasOwnProperty("COLOR_1")) {
                        let buffersource = new Uint16Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.COLOR_1].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].attributes.COLOR_1].bufferView].byteLength / Uint16Array.BYTES_PER_ELEMENT);
                        let colorvalues = new Array();
                        buffersource.forEach((value) => {
                            let fvalue = value / 65535.0;
                            colorvalues.push(fvalue);
                        })
                        buffersource = new Float32Array(colorvalues);
                        meshnode.metallicbuffer = window.core.graphics3d.context.createBuffer();
                        window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ARRAY_BUFFER, meshnode.metallicbuffer);
                        window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                        window.core.graphics3d.context.enableVertexAttribArray(attributecount);
                        window.core.graphics3d.context.vertexAttribPointer(attributecount, 4, window.core.graphics3d.context.FLOAT, true, 0, 0);
                        attributecount++;
                    }
                    if (meshnode.primitives[0].hasOwnProperty("indices")) {
                        let buffersource = new Uint16Array(binary, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].indices].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[meshnode.primitives[0].indices].bufferView].byteLength / Uint16Array.BYTES_PER_ELEMENT);
                        meshnode.indexbuffer = window.core.graphics3d.context.createBuffer();
                        window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.ELEMENT_ARRAY_BUFFER, meshnode.indexbuffer);
                        window.core.graphics3d.context.bufferData(window.core.graphics3d.context.ELEMENT_ARRAY_BUFFER, buffersource, window.core.graphics3d.context.STATIC_DRAW);
                        meshnode.indexcount = buffersource.length;
                    }
                    window.core.graphics3d.context.bindVertexArray(null);
                    delete meshnode.primitives;
                }
            })
        }
        if (gltf.hasOwnProperty("animations")) {
            gltf.animations.forEach((animation) => {
                animation.frame = 0;
                animation.frames = 0;
                animation.channels.forEach((channel) => {
                    channel.node = channel.target.node;
                    channel.enabled = false;
                    if (channel.target.path === "translation") {
                        channel.type = 0;
                        channel.size = 3;
                        channel.x = 0;
                        channel.y = channel.size;
                        channel.buffersource = new Float32Array(binary, gltf.bufferViews[gltf.accessors[animation.samplers[channel.sampler].output].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[animation.samplers[channel.sampler].output].bufferView].byteLength / Float32Array.BYTES_PER_ELEMENT);
                        if ((channel.buffersource.length / channel.size) !== 2) {
                            animation.frames = (channel.buffersource.length / channel.size);
                            channel.enabled = true;
                        }
                    }
                    if (channel.target.path === "rotation") {
                        channel.type = 1;
                        channel.size = 4;
                        channel.x = 0;
                        channel.y = channel.size;
                        channel.buffersource = new Float32Array(binary, gltf.bufferViews[gltf.accessors[animation.samplers[channel.sampler].output].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[animation.samplers[channel.sampler].output].bufferView].byteLength / Float32Array.BYTES_PER_ELEMENT);
                        if ((channel.buffersource.length / channel.size) !== 2) {
                            animation.frames = (channel.buffersource.length / channel.size);
                            channel.enabled = true;
                        }
                    }
                    if (channel.target.path === "scale") {
                        channel.type = 2;
                        channel.size = 3;
                        channel.x = 0;
                        channel.y = channel.size;
                        channel.buffersource = new Float32Array(binary, gltf.bufferViews[gltf.accessors[animation.samplers[channel.sampler].output].bufferView].byteOffset, gltf.bufferViews[gltf.accessors[animation.samplers[channel.sampler].output].bufferView].byteLength / Float32Array.BYTES_PER_ELEMENT);
                        if ((channel.buffersource.length / channel.size) !== 2) {
                            animation.frames = (channel.buffersource.length / channel.size);
                            channel.enabled = true;
                        }
                    }
                })
            })
        }
        delete gltf.asset;
        delete gltf.accessors;
        delete gltf.bufferViews;
        delete gltf.buffers;
        return gltf;
    }
}
export class BaseGlsl {
    static OFFSCREEN_MODE = 0;
    static ONSCREEN_MODE = 1;
    static DEPTH_TYPE = 2;
    static COLOR_TYPE = 3;
    static async load(mode, type, url) {
        let request = await fetch(url);
        let arraybuffer = await request.arrayBuffer();

        let sources = new TextDecoder().decode(arraybuffer).split("/**---------------------*/");

        if (mode === BaseGlsl.OFFSCREEN_MODE) {
            let vertexshader = window.core.graphics3d.context.createShader(window.core.graphics3d.context.VERTEX_SHADER);
            window.core.graphics3d.context.shaderSource(vertexshader, sources[0]);
            window.core.graphics3d.context.compileShader(vertexshader);

            let fragmentshader = window.core.graphics3d.context.createShader(window.core.graphics3d.context.FRAGMENT_SHADER);
            window.core.graphics3d.context.shaderSource(fragmentshader, sources[1]);
            window.core.graphics3d.context.compileShader(fragmentshader);

            let program = window.core.graphics3d.context.createProgram();
            window.core.graphics3d.context.attachShader(program, vertexshader);
            window.core.graphics3d.context.attachShader(program, fragmentshader);
            window.core.graphics3d.context.linkProgram(program);

            let framebuffer = window.core.graphics3d.context.createFramebuffer();
            let texture = window.core.graphics3d.context.createTexture();
            window.core.graphics3d.context.bindFramebuffer(window.core.graphics3d.context.FRAMEBUFFER, framebuffer);
            if (type === BaseGlsl.DEPTH_TYPE) {
                window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, texture);
                window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_WRAP_S, window.core.graphics3d.context.CLAMP_TO_EDGE);
                window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_WRAP_T, window.core.graphics3d.context.CLAMP_TO_EDGE);
                window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_MIN_FILTER, window.core.graphics3d.context.NEAREST);
                window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_MAG_FILTER, window.core.graphics3d.context.NEAREST);
                window.core.graphics3d.context.texImage2D(window.core.graphics3d.context.TEXTURE_2D, 0, window.core.graphics3d.context.DEPTH_COMPONENT32F, window.core.state.shadowwidth, window.core.state.shadowheight, 0, window.core.graphics3d.context.DEPTH_COMPONENT, window.core.graphics3d.context.FLOAT, null);
                window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, null);
                window.core.graphics3d.context.framebufferTexture2D(window.core.graphics3d.context.FRAMEBUFFER, window.core.graphics3d.context.DEPTH_ATTACHMENT, window.core.graphics3d.context.TEXTURE_2D, texture, 0);
            }
            if (type === BaseGlsl.COLOR_TYPE) {
                window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, texture);
                window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_WRAP_S, window.core.graphics3d.context.CLAMP_TO_EDGE);
                window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_WRAP_T, window.core.graphics3d.context.CLAMP_TO_EDGE);
                window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_MIN_FILTER, window.core.graphics3d.context.NEAREST);
                window.core.graphics3d.context.texParameteri(window.core.graphics3d.context.TEXTURE_2D, window.core.graphics3d.context.TEXTURE_MAG_FILTER, window.core.graphics3d.context.NEAREST);
                window.core.graphics3d.context.texImage2D(window.core.graphics3d.context.TEXTURE_2D, 0, window.core.graphics3d.context.RGBA32F, window.core.state.shadowwidth, window.core.state.shadowheight, 0, window.core.graphics3d.context.RGBA, window.core.graphics3d.context.FLOAT, null);
                window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, null);
                window.core.graphics3d.context.framebufferTexture2D(window.core.graphics3d.context.FRAMEBUFFER, window.core.graphics3d.context.COLOR_ATTACHMENT0, window.core.graphics3d.context.TEXTURE_2D, texture, 0);
            }
            if (!window.core.graphics3d.context.getShaderParameter(vertexshader, window.core.graphics3d.context.COMPILE_STATUS)) {
                console.debug(`vertex shader log: ${window.core.graphics3d.context.getShaderInfoLog(vertexshader)}`);
            }
            if (!window.core.graphics3d.context.getShaderParameter(fragmentshader, window.core.graphics3d.context.COMPILE_STATUS)) {
                console.debug(`fragment shader log: ${window.core.graphics3d.context.getShaderInfoLog(fragmentshader)}`);
            }
            if (!window.core.graphics3d.context.getProgramParameter(program, window.core.graphics3d.context.LINK_STATUS)) {
                console.debug(`program log: ${window.core.graphics3d.context.getProgramInfoLog(program)}`);
            }
            switch (window.core.graphics3d.context.checkFramebufferStatus(window.core.graphics3d.context.FRAMEBUFFER)) {
                case window.core.graphics3d.context.FRAMEBUFFER_UNSUPPORTED:
                    console.debug(`framebuffer log: framebuffer unsupported attachment`);
                    break;
                case window.core.graphics3d.context.FRAMEBUFFER_INCOMPLETE_ATTACHMENT:
                    console.debug(`framebuffer log: framebuffer incomplete attachment`);
                    break;
                case window.core.graphics3d.context.FRAMEBUFFER_INCOMPLETE_DIMENSIONS:
                    console.debug(`framebuffer log: framebuffer incomplete dimensions`);
                    break;
                case window.core.graphics3d.context.FRAMEBUFFER_INCOMPLETE_MULTISAMPLE:
                    console.debug(`framebuffer log: framebuffer incomplete multisample`);
                    break;
                case window.core.graphics3d.context.FRAMEBUFFER_INCOMPLETE_MISSING_ATTACHMENT:
                    console.debug(`framebuffer log: framebuffer incomplete missing attachment`);
                    break;
                case window.core.graphics3d.context.FRAMEBUFFER_UNDEFINED:
                    console.debug(`framebuffer log: framebuffer undefined`);
                    break;
                default:
                    break;
            }
            window.core.graphics3d.context.bindFramebuffer(window.core.graphics3d.context.FRAMEBUFFER, null);

            let glsl = {};
            glsl.vertexshader = vertexshader;
            glsl.fragmentshader = fragmentshader;
            glsl.program = program;
            glsl.texture = texture;
            glsl.framebuffer = framebuffer;
            return glsl;
        }
        if (mode === BaseGlsl.ONSCREEN_MODE) {
            let vertexshader = window.core.graphics3d.context.createShader(window.core.graphics3d.context.VERTEX_SHADER);
            window.core.graphics3d.context.shaderSource(vertexshader, sources[0]);
            window.core.graphics3d.context.compileShader(vertexshader);

            let fragmentshader = window.core.graphics3d.context.createShader(window.core.graphics3d.context.FRAGMENT_SHADER);
            window.core.graphics3d.context.shaderSource(fragmentshader, sources[1]);
            window.core.graphics3d.context.compileShader(fragmentshader);

            let program = window.core.graphics3d.context.createProgram();
            window.core.graphics3d.context.attachShader(program, vertexshader);
            window.core.graphics3d.context.attachShader(program, fragmentshader);
            window.core.graphics3d.context.linkProgram(program);

            if (!window.core.graphics3d.context.getShaderParameter(vertexshader, window.core.graphics3d.context.COMPILE_STATUS)) {
                console.debug(`vertex shader log: ${window.core.graphics3d.context.getShaderInfoLog(vertexshader)}`);
            }
            if (!window.core.graphics3d.context.getShaderParameter(fragmentshader, window.core.graphics3d.context.COMPILE_STATUS)) {
                console.debug(`fragment shader log: ${window.core.graphics3d.context.getShaderInfoLog(fragmentshader)}`);
            }
            if (!window.core.graphics3d.context.getProgramParameter(program, window.core.graphics3d.context.LINK_STATUS)) {
                console.debug(`program log: ${window.core.graphics3d.context.getProgramInfoLog(program)}`);
            }

            let glsl = {};
            glsl.vertexshader = vertexshader;
            glsl.fragmentshader = fragmentshader;
            glsl.program = program;
            return glsl;
        }


    }
}
export class BaseUbo {
    static async load(url) {
        let request = await fetch(url);
        let json = await request.json();
        let uniformbuffersource = new Float32Array(json);
        let uniformbuffer = window.core.graphics3d.context.createBuffer();
        window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.UNIFORM_BUFFER, uniformbuffer);
        window.core.graphics3d.context.bufferData(window.core.graphics3d.context.UNIFORM_BUFFER, uniformbuffersource, window.core.graphics3d.context.STATIC_DRAW);
        window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.UNIFORM_BUFFER, null);
        let ubo = {};
        ubo.uniformbuffer = uniformbuffer;
        return ubo;
    }
}

export class BaseCamera {
    _ubo;
    constructor(ubo) {
        this._ubo = ubo;
    }
    static async load(url) {
        let ubo = await BaseUbo.load(url);
        return new BaseCamera(ubo);
    }
    enable(program, index) {
        window.core.graphics3d.context.uniformBlockBinding(program, index, index);
        window.core.graphics3d.context.bindBufferBase(window.core.graphics3d.context.UNIFORM_BUFFER, index, this._ubo.uniformbuffer);
    }
    disable(index) {
        window.core.graphics3d.context.bindBufferBase(window.core.graphics3d.context.UNIFORM_BUFFER, index, null);
    }
}
export class BaseLight {
    _ubo;
    constructor(ubo) {
        this._ubo = ubo;
    }
    static async load(url) {
        let ubo = await BaseUbo.load(url);
        return new BaseLight(ubo);
    }
    enable(program, index) {
        window.core.graphics3d.context.uniformBlockBinding(program, index, index);
        window.core.graphics3d.context.bindBufferBase(window.core.graphics3d.context.UNIFORM_BUFFER, index, this._ubo.uniformbuffer);
    }
    disable(index) {
        window.core.graphics3d.context.bindBufferBase(window.core.graphics3d.context.UNIFORM_BUFFER, index, null);
    }
}
export class BaseUser {
    _ubo;
    constructor(ubo) {
        this._ubo = ubo;
    }
    static async load(url) {
        let ubo = await BaseUbo.load(url);
        return new BaseUser(ubo);
    }
    enable(program, index) {
        window.core.graphics3d.context.uniformBlockBinding(program, index, index);
        window.core.graphics3d.context.bindBufferBase(window.core.graphics3d.context.UNIFORM_BUFFER, index, this._ubo.uniformbuffer);
    }
    disable(index) {
        window.core.graphics3d.context.bindBufferBase(window.core.graphics3d.context.UNIFORM_BUFFER, index, null);
    }
    refresh(tx, tz, ry) {
        let uniformbuffersource = new Float32Array([
            ...glMatrix.mat4.fromRotationTranslationScale(glMatrix.mat4.create(), glMatrix.quat.fromEuler(glMatrix.quat.create(), 0, 0, 0), glMatrix.vec3.fromValues(tx, 0.0, tz), glMatrix.vec3.fromValues(1.0, 1.0, 1.0)),
            ...glMatrix.mat4.fromRotationTranslationScale(glMatrix.mat4.create(), glMatrix.quat.fromEuler(glMatrix.quat.create(), 0, ry, 0), glMatrix.vec3.fromValues(0.0, 0.0, 0.0), glMatrix.vec3.fromValues(1.0, 1.0, 1.0)),
        ]);
        window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.UNIFORM_BUFFER, this._ubo.uniformbuffer);
        window.core.graphics3d.context.bufferSubData(window.core.graphics3d.context.UNIFORM_BUFFER, 0, uniformbuffersource);
        window.core.graphics3d.context.bindBuffer(window.core.graphics3d.context.UNIFORM_BUFFER, null);
    }
}

export class BaseTerrain {
    _gltf;
    constructor(gltf) {
        this._gltf = gltf;
    }
    static async load(url) {
        let gltf = await BaseGlb.load(url);
        return new BaseTerrain(gltf);
    }
    render(program) {
        if (this._gltf.scenes[this._gltf.scene].hasOwnProperty("nodes")) {
            this._gltf.scenes[this._gltf.scene].nodes.forEach((nodeindex) => {
                let parentnode = this._gltf.nodes[nodeindex];
                if (parentnode.hasOwnProperty("mesh")) {
                    let meshnode = this._gltf.meshes[parentnode.mesh];
                    window.core.graphics3d.context.uniform1i(window.core.graphics3d.context.getUniformLocation(program, `is_skinned`), 0);
                    window.core.graphics3d.context.uniformMatrix4fv(window.core.graphics3d.context.getUniformLocation(program, `mesh_transformation`), window.core.graphics3d.context.FALSE, parentnode.matrix);
                    window.core.graphics3d.context.bindVertexArray(meshnode.vertexarray);
                    window.core.graphics3d.context.drawElements(window.core.graphics3d.context.TRIANGLES, meshnode.indexcount, window.core.graphics3d.context.UNSIGNED_SHORT, 0);
                    window.core.graphics3d.context.bindVertexArray(null);
                }
            })
        }
    }
}
export class BaseMale {
    _gltf;
    constructor(gltf) {
        this._gltf = gltf;
    }
    static async load(url) {
        let gltf = await BaseGlb.load(url);
        return new BaseMale(gltf);
    }
    render(program, index) {
        if (this._gltf.scenes[this._gltf.scene].hasOwnProperty("nodes")) {
            this._gltf.scenes[this._gltf.scene].nodes.forEach((nodeindex) => {
                let parentnode = this._gltf.nodes[nodeindex];
                if (parentnode.hasOwnProperty("children")) {
                    parentnode.children.forEach((childindex) => {
                        let childnode = this._gltf.nodes[childindex];
                        if (childnode.hasOwnProperty("mesh") && childnode.hasOwnProperty("skin")) {
                            let skinnode = this._gltf.skins[childnode.mesh];
                            let meshnode = this._gltf.meshes[childnode.mesh];
                            window.core.graphics3d.context.activeTexture(window.core.graphics3d.context.TEXTURE0 + index);
                            window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, skinnode.skin_joint_texture);
                            window.core.graphics3d.context.uniform1i(window.core.graphics3d.context.getUniformLocation(program, `skin_texture`), index);
                            window.core.graphics3d.context.uniform1i(window.core.graphics3d.context.getUniformLocation(program, `is_skinned`), 1);
                            window.core.graphics3d.context.uniformMatrix4fv(window.core.graphics3d.context.getUniformLocation(program, `mesh_transformation`), window.core.graphics3d.context.FALSE, childnode.matrix);
                            window.core.graphics3d.context.bindVertexArray(meshnode.vertexarray);
                            window.core.graphics3d.context.drawElements(window.core.graphics3d.context.TRIANGLES, meshnode.indexcount, window.core.graphics3d.context.UNSIGNED_SHORT, 0);
                            window.core.graphics3d.context.bindVertexArray(null);
                            window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, null);
                        }
                    })
                }
            })
        }
    }
    transform(gltf, node, parentTransform) {
        glMatrix.mat4.fromRotationTranslationScale(node.matrix, node.rotation, node.translation, node.scale);
        glMatrix.mat4.multiply(node.worldmatrix, parentTransform, node.matrix);
        glMatrix.mat4.invert(node.inversematrix, node.worldmatrix);
        glMatrix.mat4.transpose(node.normalmatrix, node.inversematrix);
        if (node.hasOwnProperty("children")) {
            node.children.forEach((childindex) => {
                this.transform(gltf, gltf.nodes[childindex], node.worldmatrix);
            })
        }
    }
    hierarchy(gltf, rootTransform) {
        gltf.nodes.forEach((node) => {
            this.transform(gltf, node, rootTransform);
        })
    }
    refresh() {
        this.hierarchy(this._gltf, glMatrix.mat4.create());
        if (this._gltf.scenes[this._gltf.scene].hasOwnProperty("nodes")) {
            this._gltf.scenes[this._gltf.scene].nodes.forEach((nodeindex) => {
                let parentnode = this._gltf.nodes[nodeindex];
                if (parentnode.hasOwnProperty("children")) {
                    parentnode.children.forEach((childindex) => {
                        let childnode = this._gltf.nodes[childindex];
                        if (childnode.hasOwnProperty("skin")) {
                            let skinnode = this._gltf.skins[childnode.skin];
                            let skin_texture_width = Math.ceil(Math.sqrt(skinnode.joints.length * 8));
                            let skin_texture_data = new Float32Array(Math.pow(skin_texture_width, 2) * 4);

                            let mainnode = this._gltf.nodes[this._gltf.meshroot];
                            let i = 0;
                            skinnode.joints.forEach((jointindex) => {
                                let jointnode = this._gltf.nodes[jointindex];
                                let jointmatrix = glMatrix.mat4.clone(jointnode.worldmatrix);

                                let inversematrix = skinnode.inverses[i];
                                glMatrix.mat4.mul(jointmatrix, jointmatrix, inversematrix);
                                glMatrix.mat4.mul(jointmatrix, mainnode.inversematrix, jointmatrix);

                                let normalmatrix = glMatrix.mat4.create();
                                glMatrix.mat4.invert(normalmatrix, jointmatrix);
                                glMatrix.mat4.transpose(normalmatrix, normalmatrix);

                                skin_texture_data.set(jointmatrix, i * 32);
                                skin_texture_data.set(normalmatrix, i * 32 + 16);
                                ++i;
                            })
                            window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, skinnode.skin_joint_texture);
                            window.core.graphics3d.context.texImage2D(window.core.graphics3d.context.TEXTURE_2D, 0, window.core.graphics3d.context.RGBA32F, skin_texture_width, skin_texture_width, 0, window.core.graphics3d.context.RGBA, window.core.graphics3d.context.FLOAT, skin_texture_data);
                            window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, null);
                        }
                    })
                }
            })
        }
    }
    animate(index, loop) {
        if (this._gltf.hasOwnProperty("animations")) {
            let animation = this._gltf.animations[index];
            if (animation.frame < animation.frames) {
                animation.frame++;
                animation.channels.forEach((channel) => {
                    switch (channel.type) {
                        case 0:
                            if (channel.enabled) {
                                if (animation.frame < animation.frames) {
                                    channel.x += channel.size;
                                    channel.y += channel.size;
                                    this._gltf.nodes[channel.node].translation = channel.buffersource.slice(channel.x, channel.y);
                                } else {
                                    channel.x = 0;
                                    channel.y = channel.size;
                                }
                            }
                            break;
                        case 1:
                            if (channel.enabled) {
                                if (animation.frame < animation.frames) {
                                    channel.x += channel.size;
                                    channel.y += channel.size;
                                    this._gltf.nodes[channel.node].rotation = channel.buffersource.slice(channel.x, channel.y);
                                } else {
                                    channel.x = 0;
                                    channel.y = channel.size;
                                }
                            }
                            break;
                        case 2:
                            if (channel.enabled) {
                                if (animation.frame < animation.frames) {
                                    channel.x += channel.size;
                                    channel.y += channel.size;
                                    this._gltf.nodes[channel.node].scale = channel.buffersource.slice(channel.x, channel.y);
                                } else {
                                    channel.x = 0;
                                    channel.y = channel.size;
                                }
                            }
                            break;
                        default:
                            break;
                    }
                })
            } else {
                if (loop) {
                    animation.frame = 0;
                } else {

                }
            }
        }
    }
    deinitialize() { }
}


export class BaseDebugging {
    _glsl;
    constructor(glsl) {
        this._glsl = glsl;
    }
    static async load(mode, type, url) {
        let glsl = await BaseGlsl.load(mode, type, url);
        return new BaseDebugging(glsl);
    }
    get program() {
        return this._glsl.program;
    }
    enable() {
        window.core.graphics3d.context.viewport(0, 0, window.core.state.width, window.core.state.height);
        window.core.graphics3d.context.enable(window.core.graphics3d.context.DEPTH_TEST);
        window.core.graphics3d.context.clear(window.core.graphics3d.context.DEPTH_BUFFER_BIT | window.core.graphics3d.context.COLOR_BUFFER_BIT);
        window.core.graphics3d.context.useProgram(this._glsl.program);
    }
    disable() {
        window.core.graphics3d.context.useProgram(null);
        window.core.graphics3d.context.disable(window.core.graphics3d.context.DEPTH_TEST);
    }
}
export class BaseShadowing {
    _glsl;
    constructor(glsl) {
        this._glsl = glsl;
    }
    static async load(mode, type, url) {
        let glsl = await BaseGlsl.load(mode, type, url);
        return new BaseShadowing(glsl);
    }
    get program() {
        return this._glsl.program;
    }
    get texture() {
        return this._glsl.texture;
    }
    enable() {
        window.core.graphics3d.context.bindFramebuffer(window.core.graphics3d.context.FRAMEBUFFER, this._glsl.framebuffer);
        window.core.graphics3d.context.viewport(0, 0, window.core.state.shadowwidth, window.core.state.shadowheight);
        window.core.graphics3d.context.enable(window.core.graphics3d.context.DEPTH_TEST);
        window.core.graphics3d.context.clear(window.core.graphics3d.context.DEPTH_BUFFER_BIT);
        window.core.graphics3d.context.useProgram(this._glsl.program);
    }
    disable() {
        window.core.graphics3d.context.useProgram(null);
        window.core.graphics3d.context.disable(window.core.graphics3d.context.DEPTH_TEST);
        window.core.graphics3d.context.bindFramebuffer(window.core.graphics3d.context.FRAMEBUFFER, null);
    }
}
export class BaseLighting {
    _glsl;
    constructor(glsl) {
        this._glsl = glsl;
    }
    static async load(mode, type, url) {
        let glsl = await BaseGlsl.load(mode, type, url);
        return new BaseLighting(glsl);
    }
    get program() {
        return this._glsl.program;
    }
    set texture(value) {
        this._glsl.texture = value;
    }
    enable() {
        window.core.graphics3d.context.viewport(0, 0, window.core.state.width, window.core.state.height);
        window.core.graphics3d.context.enable(window.core.graphics3d.context.DEPTH_TEST);
        window.core.graphics3d.context.clear(window.core.graphics3d.context.DEPTH_BUFFER_BIT | window.core.graphics3d.context.COLOR_BUFFER_BIT);
        window.core.graphics3d.context.useProgram(this._glsl.program);
        window.core.graphics3d.context.activeTexture(window.core.graphics3d.context.TEXTURE0);
        window.core.graphics3d.context.bindTexture(window.core.graphics3d.context.TEXTURE_2D, this._glsl.texture);
        window.core.graphics3d.context.uniform1i(window.core.graphics3d.context.getUniformLocation(this._glsl.program, `shadow_texture`), 0);
    }
    disable() {
        window.core.graphics3d.context.useProgram(null);
        window.core.graphics3d.context.disable(window.core.graphics3d.context.DEPTH_TEST);
    }
}

export class BaseSimulator {
    constructor() { }
    _initialize() {
        window.core = {};

        window.core.state = {};
        window.core.state.zoom = 24.0;
        window.core.state.scale = 1;
        window.core.state.width = window.innerWidth / window.core.state.scale;
        window.core.state.height = window.innerHeight / window.core.state.scale;
        window.core.state.ratio = window.core.state.width / window.core.state.height;
        window.core.state.shadowresolution = 4096;
        window.core.state.shadowwidth = window.core.state.shadowresolution / window.core.state.scale;
        window.core.state.shadowheight = window.core.state.shadowresolution / window.core.state.scale;
        window.core.state.debug = true;
        window.core.state.error = false;
        window.core.state.loaded = false;
        window.core.state.running = false;

        window.core.dom = {};
        window.core.dom.viewport = document.getElementById("viewport");
        window.core.dom.canvas = document.getElementById("canvas");
        window.core.dom.progress = document.getElementById("progress");
        window.core.dom.error = document.getElementById("error");
        window.core.dom.title = document.getElementById("title");
        window.core.dom.message = document.getElementById("message");
        window.core.dom.launcher = document.getElementById("launcher");
        window.core.dom.copyright = document.getElementById("copyright");

        window.core.timer = {};
        window.core.timer.frame = 0;

        window.core.physics = {};
        window.core.physics.context = new RAPIER.World({ x: 0.0, y: -9.81, z: 0.0 });
        window.core.physics.queue = new RAPIER.EventQueue(true);

        window.core.audio = {};
        window.core.audio.context = new AudioContext({ latencyHint: "interactive", sampleRate: 44100 });

        window.core.graphics3d = {};
        window.core.graphics3d.context = new OffscreenCanvas(window.core.state.width, window.core.state.height).getContext("webgl2");
        window.core.graphics3d.context.getExtension("EXT_color_buffer_float");
        window.core.graphics3d.context.canvas.width = window.core.state.width;
        window.core.graphics3d.context.canvas.height = window.core.state.height;

        window.core.graphics2d = {};
        window.core.graphics2d.context = new OffscreenCanvas(window.core.state.width, window.core.state.height).getContext("2d");
        window.core.graphics2d.context.canvas.width = window.core.state.width;
        window.core.graphics2d.context.canvas.height = window.core.state.height;

        window.core.graphics = {};
        window.core.graphics.context = document.getElementById("canvas").getContext("2d");
        window.core.graphics.context.canvas.width = window.core.state.width;
        window.core.graphics.context.canvas.height = window.core.state.height;

        window.content = {};
        window.renderer = {};
    }
    _load() {
        window.core.dom.viewport.style.display = "none";
        window.core.dom.progress.style.display = "flex";
        window.core.dom.error.style.display = "none";
        window.core.dom.launcher.style.display = "none";
        window.core.dom.copyright.style.display = "none";
        Promise.all([
            Promise.all([
                BaseCamera.load("https://ljrichardceo.github.io/simulator/assets/cameras/camera.overhead.json"),
                BaseLight.load("https://ljrichardceo.github.io/simulator/assets/lights/light.gracecathedral.json"),
                BaseUser.load("https://ljrichardceo.github.io/simulator/assets/users/user.default.json"),
                BaseTerrain.load("https://ljrichardceo.github.io/simulator/assets/models/terrain/model.terrain.glb"),
                BaseMale.load("https://ljrichardceo.github.io/simulator/assets/models/male/model.male.glb"),
            ]),
            Promise.all([
                BaseDebugging.load(BaseGlsl.ONSCREEN_MODE, BaseGlsl.COLOR_TYPE, "https://ljrichardceo.github.io/simulator/assets/renderer/debugging/program.debugging.glsl"),
                BaseShadowing.load(BaseGlsl.OFFSCREEN_MODE, BaseGlsl.DEPTH_TYPE, "https://ljrichardceo.github.io/simulator/assets/renderer/shadowing/program.shadowing.glsl"),
                BaseLighting.load(BaseGlsl.ONSCREEN_MODE, BaseGlsl.COLOR_TYPE, "https://ljrichardceo.github.io/simulator/assets/renderer/lighting/program.lighting.glsl"),
            ]),
        ]).then((results) => {
            window.content.camera = results[0][0];
            window.content.light = results[0][1];
            window.content.user = results[0][2];
            window.content.terrain = results[0][3];
            window.content.male = results[0][4];

            window.renderer.debugging = results[1][0];
            window.renderer.shadowing = results[1][1];
            window.renderer.lighting = results[1][2];

            window.core.dom.viewport.style.display = "flex";
            window.core.dom.progress.style.display = "none";
            window.core.dom.error.style.display = "none";

            window.core.state.error = false;
            window.core.state.loaded = true;
            window.core.state.running = true;
            console.debug(window.content);
            console.debug(window.renderer);
        }).catch((error) => {
            window.core.dom.viewport.style.display = "none";
            window.core.dom.progress.style.display = "none";
            window.core.dom.error.style.display = "flex";
            window.core.dom.title.innerHTML = "Load Error";
            window.core.dom.message.innerHTML = error;

            window.core.state.error = true;
            window.core.state.loaded = false;
            window.core.state.running = false;
            console.error(error);
        });
    }
    _render() {
        if (!window.core.state.error && window.core.state.running && window.core.state.loaded) {

            window.renderer.shadowing.enable();
            window.content.camera.enable(window.renderer.shadowing.program, 0);
            window.content.light.enable(window.renderer.shadowing.program, 1);
            window.content.user.enable(window.renderer.shadowing.program, 2);

            window.content.terrain.render(window.renderer.shadowing.program);
            window.content.male.render(window.renderer.shadowing.program, 0);

            window.content.user.disable(2);
            window.content.light.disable(1);
            window.content.camera.disable(0);
            window.renderer.shadowing.disable();


            window.renderer.lighting.texture = window.renderer.shadowing.texture;
            window.renderer.lighting.enable();
            window.content.camera.enable(window.renderer.lighting.program, 0);
            window.content.light.enable(window.renderer.lighting.program, 1);
            window.content.user.enable(window.renderer.lighting.program, 2);

            window.content.terrain.render(window.renderer.lighting.program);
            window.content.male.render(window.renderer.lighting.program, 1);

            window.content.user.disable(2);
            window.content.light.disable(1);
            window.content.camera.disable(0);
            window.renderer.lighting.disable();

            window.core.graphics2d.context.clearRect(0, 0, window.core.state.width, window.core.state.height);
            window.core.graphics2d.context.font = "normal 16px gameria";
            window.core.graphics2d.context.fillStyle = "#ffffff";
            window.core.graphics2d.context.save();
            window.core.graphics2d.context.transform(1, 0, 0, 1, 8, 24);
            window.core.graphics2d.context.fillText(`HylonIG Simulator: ${window.core.timer.frame}`, 0, 0, window.core.state.width);
            window.core.graphics2d.context.restore();

            window.core.graphics.context.clearRect(0, 0, window.core.state.width, window.core.state.height);
            window.core.graphics.context.drawImage(window.core.graphics3d.context.canvas.transferToImageBitmap(), 0, 0, window.core.state.width, window.core.state.height, 0, 0, window.core.state.width, window.core.state.height);
            window.core.graphics.context.drawImage(window.core.graphics2d.context.canvas.transferToImageBitmap(), 0, 0, window.core.state.width, window.core.state.height, 0, 0, window.core.state.width, window.core.state.height);
        }
    }
    _refresh() {
        if (!window.core.state.error && window.core.state.running && window.core.state.loaded) {
            if (window.navigator.getGamepads()[0] != null) {
                if (window.navigator.getGamepads()[0].axes[1] < -0.5) {
                    window.content.male.animate(5, true);
                    window.content.user.refresh(0, -0.1, 180);
                }
                if (window.navigator.getGamepads()[0].axes[1] > 0.5) {
                    window.content.male.animate(5, true);
                    window.content.user.refresh(0, 0.1, 0);
                }
                if (window.navigator.getGamepads()[0].axes[0] < -0.5) {
                    window.content.male.animate(5, true);
                    window.content.user.refresh(-0.1, 0, -90);
                }
                if (window.navigator.getGamepads()[0].axes[0] > 0.5) {
                    window.content.male.animate(5, true);
                    window.content.user.refresh(0.1, 0, 90);
                }
                if (window.navigator.getGamepads()[0].buttons[1].pressed) {
                    window.content.male.animate(4, true);
                    window.content.user.refresh(0, 0, 0);
                }
                if (window.navigator.getGamepads()[0].buttons[8].pressed) {

                }
            }
            window.content.male.refresh();
            window.content.male.animate(3, true);
        }
    }
    _process(callback) {
        window.core.timer.frame = requestAnimationFrame(callback);
    }
    _unprocess() {
        cancelAnimationFrame(window.core.timer.frame);
    }
    _deinitialize() {
        window.core.audio.context.suspend();
        window.core.audio.context.close();

        window.core.physics.context.free();

        delete window.core;
        delete window.content;
        delete window.renderer;
    }
    _reinitialize() {
        window.location.reload();
    }
    _preloop() {
        this._initialize();
        this._load();
    }
    _loop() {
        this._render();
        this._refresh();
        this._process(this._loop.bind(this));
    }
    _unloop() {
        this._unprocess();
    }
    _postloop() {
        this._deinitialize();
    }
    _reloop() {
        this._reinitialize();
    }
    _start() {
        this._preloop();
    }
    _play() {
        this._loop();
    }
    _pause() {
        this._unloop();
    }
    _stop() {
        this._postloop();
    }
    _reset() {
        this._reloop();
    }
    launch() {
        RAPIER.init().then(() => {
            let launcher = document.getElementById("launcher");
            let button = document.getElementById("button");
            button.addEventListener("click", (event) => {
                let viewport = document.getElementById("viewport");
                viewport.addEventListener("fullscreenchange", (event) => {
                    if (document.fullscreenElement) {
                        viewport.requestPointerLock();
                        this._start();
                        this._play();
                    } else {
                        this._pause();
                        this._stop();
                        this._reset();
                        document.exitPointerLock();
                    }
                });
                viewport.requestFullscreen();
            })
            launcher.style.display = "flex";

        }).catch((error) => {
            console.error(error);
        });
    }
}

let simulator = new BaseSimulator();
simulator.launch();

