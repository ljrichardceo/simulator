#version 300 es

precision mediump float;

layout(std140) uniform Camera {
    mat4 camera_projection;
    mat4 camera_observation;
    vec3 camera_position;
};
layout(std140) uniform User {
    mat4 user_background;
    mat4 user_foreground;
};

layout(location = 0) in vec3 position_attribute;
layout(location = 1) in vec4 color_attribute;

out vec4 shared_color;

void main(void) {
    shared_color = color_attribute;
    gl_Position = camera_projection * camera_observation * user_background * vec4(position_attribute, 1.0f);
}/**---------------------*/#version 300 es

precision mediump float;

layout(std140) uniform Camera {
    mat4 camera_projection;
    mat4 camera_observation;
    vec3 camera_position;
};
layout(std140) uniform User {
    mat4 user_background;
    mat4 user_foreground;
};

in vec4 shared_color;

out vec4 final_color;

void main(void) {
    final_color = shared_color * vec4(1.0);
}