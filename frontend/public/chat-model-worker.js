// Run the native importers off the main thread. Only the selected file is supplied.
self.onmessage = async ({ data: file }) => {
    try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        if (/\.(step|stp|iges|igs|brep)$/i.test(file.name)) {
            importScripts('/chat-models/occt-import-js.js')
            const cad = await self.occtimportjs({ locateFile: name => '/chat-models/' + name })
            const read = /\.brep$/i.test(file.name) ? cad.ReadBrepFile :
                /\.ig(es|s)$/i.test(file.name) ? cad.ReadIgesFile : cad.ReadStepFile
            const result = read(bytes, null)
            if (!result.success) throw Error()
            self.postMessage({ meshes: result.meshes })
        } else {
            importScripts('/chat-models/assimpjs.js')
            const importer = await self.assimpjs({ locateFile: name => '/chat-models/' + name })
            const files = new importer.FileList()
            files.AddFile(file.name.split('/').pop(), bytes)
            const result = importer.ConvertFileList(files, 'glb2')
            if (!result.IsSuccess() || !result.FileCount()) throw Error()
            self.postMessage({ glb: result.GetFile(0).GetContent().slice().buffer })
        }
    } catch { self.postMessage(null) }
}
