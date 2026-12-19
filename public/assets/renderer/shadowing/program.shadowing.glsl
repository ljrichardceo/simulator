#version 300 es

precision mediump float;

layout(std140) uniform Camera {
    mat4 camera_projection;
    mat4 camera_observation;
    vec3 camera_position;
};
layout(std140) uniform Light {
    mat4 light_projection;
    mat4 light_observation;
    vec3 light_position;
    vec3 light_l00;
    vec3 light_l1m1;
    vec3 light_l10;
    vec3 light_l11;
    vec3 light_l2m2;
    vec3 light_l2m1;
    vec3 light_l20;
    vec3 light_l21;
    vec3 light_l22;
};
layout(std140) uniform User {
    mat4 user_background;
    mat4 user_foreground;
};

uniform mat4 mesh_transformation;
uniform sampler2D skin_texture;
uniform int is_skinned;

layout(location = 0) in vec3 position_attribute;
layout(location = 1) in vec3 normal_attribute;
layout(location = 2) in vec4 albedo_attribute;
layout(location = 3) in vec4 metallic_attribute;
layout(location = 4) in vec4 joint_attribute;
layout(location = 5) in vec4 weight_attribute;

mat4 compute_matrix_from_texture(sampler2D s, int index) {
    mat4 result = mat4(1);
    int texSize = textureSize(s, 0)[0];
    int pixelIndex = index * 4;
    for(int i = 0; i < 4; ++i) {
        int x = (pixelIndex + i) % texSize;
        int y = (pixelIndex + i - x) / texSize;
        result[i] = texelFetch(s, ivec2(x, y), 0);
    }
    return result;
}
mat4 compute_skinning_position_matrix() {
    mat4 skin_matrix = mat4(0);
    skin_matrix += weight_attribute.x * compute_matrix_from_texture(skin_texture, int(joint_attribute.x) * 2) +
        weight_attribute.y * compute_matrix_from_texture(skin_texture, int(joint_attribute.y) * 2) +
        weight_attribute.z * compute_matrix_from_texture(skin_texture, int(joint_attribute.z) * 2) +
        weight_attribute.w * compute_matrix_from_texture(skin_texture, int(joint_attribute.w) * 2);
    if(skin_matrix == mat4(0)) {
        return mat4(1);
    }
    return skin_matrix;
}

void main(void) {
    if(is_skinned == 0) {
        gl_Position = light_projection * light_observation * user_background * mesh_transformation * vec4(position_attribute, 1.0f);
    }
    if(is_skinned == 1) {
        mat4 skin_position_matrix = compute_skinning_position_matrix();
        gl_Position = light_projection * light_observation * user_foreground * mesh_transformation * skin_position_matrix * vec4(position_attribute, 1.0f);
    }
}/**---------------------*/#version 300 es

precision mediump float;

layout(std140) uniform Camera {
    mat4 camera_projection;
    mat4 camera_observation;
    vec3 camera_position;
};
layout(std140) uniform Light {
    mat4 light_projection;
    mat4 light_observation;
    vec3 light_position;
    vec3 light_l00;
    vec3 light_l1m1;
    vec3 light_l10;
    vec3 light_l11;
    vec3 light_l2m2;
    vec3 light_l2m1;
    vec3 light_l20;
    vec3 light_l21;
    vec3 light_l22;
};
layout(std140) uniform User {
    mat4 user_background;
    mat4 user_foreground;
};

uniform mat4 mesh_transformation;
uniform sampler2D skin_texture;
uniform int is_skinned;

void main(void) {
    gl_FragDepth = gl_FragCoord.z;
}