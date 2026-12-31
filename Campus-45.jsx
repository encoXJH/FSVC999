(function () {
    var comp = app.project.activeItem;
    if (!(comp instanceof CompItem)) {
        alert("请先打开含 Campus.c4d 的合成，再运行脚本。");
        return;
    }
    var name = "校园沙盘 45°";
    if (comp.layer(name) || comp.layer("沙盘控制")) {
        alert("合成里已有校园沙盘 45° 摄像机。请选中沙盘控制空对象，在效果控件中调节环绕角度和距离。");
        return;
    }
    app.beginUndoGroup("建立校园沙盘摄像机");
    var cam, control;
    try {
        var cx = comp.width / 2, cy = comp.height / 2;
        cam = comp.layers.addCamera(name, [cx, cy]);
        cam.startTime = 0;
        cam.inPoint = 0;
        cam.outPoint = comp.duration;
        cam.autoOrient = AutoOrientType.CAMERA_OR_POINT_OF_INTEREST;
        var tr = cam.property("ADBE Transform Group");
        tr.property("ADBE Anchor Point").setValue([cx,cy,0]);
        cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").setValue(comp.width * 35 / 36);
        control = comp.layers.addNull(comp.duration);
        control.name = "沙盘控制";
        var fx = control.property("ADBE Effect Parade");
        function slider(label, val) {
            var s = fx.addProperty("ADBE Slider Control");
            s.name = label;
            s.property(1).setValue(val);
        }
        slider("环绕角度",30);
        slider("镜头距离",1250);
        var pos = tr.property("ADBE Position");
        pos.expression = [
            'var a = degreesToRadians(thisComp.layer("沙盘控制").effect("环绕角度")(1));',
            'var d = Math.max(0.01,thisComp.layer("沙盘控制").effect("镜头距离")(1))/Math.sqrt(2);',
            'var c = transform.pointOfInterest;',
            '[c[0]+d*Math.sin(a), c[1]-d, c[2]-d*Math.cos(a)];'
        ].join("\n");
        if (pos.expressionError) throw Error(pos.expressionError);
        control.selected = true;
        alert("摄像机已建立。选中 Campus.c4d，在 Cineware 的 Project Settings > Camera 选择 Centered Comp Camera。再选沙盘控制空对象，按 F3 调节环绕角度和镜头距离。");
    } catch (err) {
        if (control) control.remove();
        if (cam) cam.remove();
        alert("建立摄像机失败：" + err.toString());
    } finally {
        app.endUndoGroup();
    }
})();
