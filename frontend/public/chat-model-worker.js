// Run the native importers off the main thread. Only the selected file is supplied.
self.onmessage = async ({ data }) => {
    const file = data instanceof File ? data : data.file
    try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        if (/\.(step|stp|iges|igs|brep)$/i.test(file.name)) {
            importScripts('/chat-models/occt-import-js.js')
            const cad = await self.occtimportjs({ locateFile: name => '/chat-models/' + name })
            const read = /\.brep$/i.test(file.name) ? cad.ReadBrepFile :
                /\.ig(es|s)$/i.test(file.name) ? cad.ReadIgesFile : cad.ReadStepFile
            const result = read(bytes, null)
            if (!result.success) throw Error()
            if (!result.meshes?.length) throw Error('No geometry found in the CAD file.')
            self.postMessage({ meshes: result.meshes })
        } else {
            importScripts('/chat-models/assimpjs.js')
            const importer = await self.assimpjs({ locateFile: name => '/chat-models/' + name })
            const files = new importer.FileList()
            files.AddFile(file.name.split('/').pop(), bytes)
            for (const companion of data.companionFiles || []) {
                files.AddFile(companion.name.split('/').pop(), new Uint8Array(await companion.arrayBuffer()))
            }
            const result = importer.ConvertFileList(files, 'glb2')
            if (!result.IsSuccess() || !result.FileCount()) throw Error(result.GetErrorCode?.() || 'Unsupported or invalid model file.')
            self.postMessage({ glb: result.GetFile(0).GetContent().slice().buffer })
        }
    } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'Model import failed.' }) }
}
