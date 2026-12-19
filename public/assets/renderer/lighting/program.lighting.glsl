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

uniform sampler2D shadow_texture;
uniform sampler2D skin_texture;
uniform mat4 mesh_transformation;
uniform int is_skinned;
uniform int is_foggy;
uniform float fog_density;

layout(location = 0) in vec3 position_attribute;
layout(location = 1) in vec3 normal_attribute;
layout(location = 2) in vec4 albedo_attribute;
layout(location = 3) in vec4 metallic_attribute;
layout(location = 4) in vec4 joint_attribute;
layout(location = 5) in vec4 weight_attribute;

out vec3 shared_position;
out vec3 shared_normal;
out vec4 shared_albedo;
out vec4 shared_metallic;
out vec4 shared_shadow;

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
    shared_albedo = albedo_attribute;
    shared_metallic = metallic_attribute;
    if(is_skinned == 0) {
        shared_position = vec3(camera_observation * user_background * mesh_transformation * vec4(position_attribute, 1.0f));
        shared_normal = vec3(camera_observation * user_background * mesh_transformation * vec4(normal_attribute, 0.0f));
        shared_shadow = light_projection * light_observation * user_background * mesh_transformation * vec4(position_attribute, 1.0f);
        gl_Position = camera_projection * camera_observation * user_background * mesh_transformation * vec4(position_attribute, 1.0f);
    }
    if(is_skinned == 1) {
        mat4 skin_position_matrix = compute_skinning_position_matrix();
        shared_position = vec3(camera_observation * user_foreground * mesh_transformation * skin_position_matrix * vec4(position_attribute, 1.0f));
        shared_normal = vec3(camera_observation * user_foreground * mesh_transformation * skin_position_matrix * vec4(normal_attribute, 0.0f));
        shared_shadow = light_projection * light_observation * user_foreground * mesh_transformation * skin_position_matrix * vec4(position_attribute, 1.0f);
        gl_Position = camera_projection * camera_observation * user_foreground * mesh_transformation * skin_position_matrix * vec4(position_attribute, 1.0f);
    }
}/**---------------------*/#version 300 es

precision mediump float;

const float LOG2 = 1.442695;

const float C1 = 0.429043f;
const float C2 = 0.511664f;
const float C3 = 0.743125f;
const float C4 = 0.886227f;
const float C5 = 0.247708f;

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

uniform sampler2D shadow_texture;
uniform sampler2D skin_texture;
uniform mat4 mesh_transformation;
uniform int is_skinned;
uniform int is_foggy;
uniform float fog_density;

in vec3 shared_position;
in vec3 shared_normal;
in vec4 shared_albedo;
in vec4 shared_metallic;
in vec4 shared_shadow;

out vec4 final_color;

float compute_shadowing(vec3 N, vec3 L) {
    vec3 shadow_coords = shared_shadow.xyz / shared_shadow.w;
    shadow_coords = shadow_coords * 0.5f + 0.5f;
    float shadow_depth = shadow_coords.z;
    float shadow_bias = max(0.05f * (1.0f - dot(N, L)), 0.005f);
    float shadow_value = 0.0f;
    vec2 shadow_size = 1.0f / vec2(2048);
    for(int x = -1; x <= 1; ++x) {
        for(int y = -1; y <= 1; ++y) {
            float shadowpcf = texture(shadow_texture, shadow_coords.xy + vec2(x, y) * shadow_size).r;
            shadow_value += shadow_depth - shadow_bias > shadowpcf ? 1.0f : 0.0f;
        }
    }
    shadow_value /= 9.0f;
    if(shadow_coords.z > 1.0f) {
        shadow_value = 0.0f;
    }
    return shadow_value;
}
vec4 compute_lighting() {
    vec3 N = normalize(shared_normal);
    vec3 L = normalize(light_position - shared_position);
    vec3 V = normalize(camera_position - shared_position);
    float D = length(camera_position - shared_position);
    vec3 H = normalize(L + V);

    float AI = 0.8f;
    float DI = max(dot(L, N), 0.0f);
    float SI = pow(max(dot(N, H), 0.0f), shared_metallic.g * 500.0f);
    float SHI = compute_shadowing(N, L);

    vec3 EC = C1 * light_l22 * (N.x * N.x - N.y * N.y) + C3 * light_l20 * N.z * N.z + C4 * light_l00 - C5 * light_l20 + 2.0f * C1 * light_l2m2 * N.x * N.y + 2.0f * C1 * light_l21 * N.x * N.z + 2.0f * C1 * light_l2m1 * N.y * N.z + 2.0f * C2 * light_l11 * N.x + 2.0f * C2 * light_l1m1 * N.y + 2.0f * C2 * light_l10 * N.z;

    vec3 AC = AI * EC;
    vec3 DC = DI * EC;
    vec3 SC = SI * EC;
    
    if(is_foggy == 1){
        float z = gl_FragCoord.z / gl_FragCoord.w;
        float fog_factor = exp2( -fog_density * fog_density * z * z * LOG2 );
        fog_factor = clamp(fog_factor, 0.0, 1.0);
        vec3 fog_color = vec3(0.5, 0.5, 0.5);
        vec3 FC = (AC + (1.0f - SHI) * (DC + SC)) * shared_albedo.rgb;
        FC = mix(fog_color, FC, fog_factor );
        FC = FC / (FC + vec3(1.0f));
        FC = pow(FC, vec3(1.0f / 2.2f));
        return vec4(FC, 1.0f);    
    }
    if(is_foggy == 0){
        vec3 FC = (AC + (1.0f - SHI) * (DC + SC)) * shared_albedo.rgb;
        FC = FC / (FC + vec3(1.0f));
        FC = pow(FC, vec3(1.0f / 2.2f));
        return vec4(FC, 1.0f);  
    }
}

void main(void) {
    final_color = compute_lighting();
}
