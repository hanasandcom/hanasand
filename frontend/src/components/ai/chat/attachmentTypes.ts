export function attachmentKind(name: string, mime = '') {
    if (/\.pdf$/i.test(name) || mime === 'application/pdf') return 'PDF'
    if (/\.zip$/i.test(name) || mime === 'application/zip') return 'ZIP'
    if (/\.(mp3|wav|ogg|m4a|flac|aac|opus|weba)$/i.test(name) || mime.startsWith('audio/')) return 'Audio'
    if (/\.(webm|mp4|mov|m4v)$/i.test(name) || mime.startsWith('video/')) return 'Video'
    if (/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name) || mime.startsWith('image/')) return 'Image'
    if (/\.(blend|fbx|obj|stl|glb|gltf|ply|3ds|dae|step|stp|iges|igs|brep|dxf|3mf|3dm|3d|three)$/i.test(name)) return '3D'
    return 'Text'
}
