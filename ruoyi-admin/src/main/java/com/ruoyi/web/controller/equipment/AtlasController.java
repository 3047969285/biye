package com.ruoyi.web.controller.equipment;

import com.ruoyi.common.core.controller.BaseController;
import com.ruoyi.common.core.domain.AjaxResult;
import com.ruoyi.common.utils.SecurityUtils;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/equipment/atlas")
public class AtlasController extends BaseController {
    private static final String READ = "@ss.hasPermi('equipment:device:list')";
    private static final String WRITE = READ + " and @ss.hasPermi('equipment:device:edit')";
    private final JdbcTemplate db;

    public AtlasController(JdbcTemplate db) {
        this.db = db;
    }

    @PostMapping("/state")
    @PreAuthorize(READ)
    public AjaxResult state(@RequestBody List<String> ids) {
        if (ids.isEmpty() || ids.size() > 256) return error("设备数量超限");
        boolean samples = SecurityUtils.hasPermi("equipment:status:list");
        String fields = samples ? ",s.status,s.temperature,s.power,s.vibration,s.rpm,"
            + " UNIX_TIMESTAMP(s.timestamp)*1000 AS observed, TIMESTAMPDIFF(SECOND,s.timestamp,NOW()) AS age" : "";
        String latest = samples ? " LEFT JOIN eq_device_status s ON s.status_id=(SELECT t.status_id"
            + " FROM eq_device_status t WHERE t.device_id=d.device_id ORDER BY t.timestamp DESC,t.status_id DESC LIMIT 1)" : "";
        if (samples) {
            fields += ",c.weather_condition AS weather, c.precipitation AS rain,"
                + " TIMESTAMPDIFF(SECOND,c.timestamp,NOW()) AS weatherAge";
            latest += " LEFT JOIN eq_climate_data c ON c.climate_id=(SELECT k.climate_id FROM eq_climate_data k"
                + " WHERE k.device_id=d.device_id AND k.timestamp<=NOW() ORDER BY k.timestamp DESC,k.climate_id DESC LIMIT 1)";
        }
        String placeholders = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
        return success(db.queryForList("SELECT d.device_id AS id,b.slot,m.filename AS model,m.revision,"
            + " a.filename AS source,a.revision AS original, UNIX_TIMESTAMP() AS clock,"
            + " IF(v.revision IN (m.revision,a.revision),v.revision,NULL) AS displayRevision" + fields
            + " FROM eq_device d LEFT JOIN eq_atlas_slot b ON b.device_id=d.device_id AND b.station=d.location"
            + " LEFT JOIN eq_atlas_asset m ON m.device_id=d.device_id AND m.kind='model'"
            + " LEFT JOIN eq_atlas_asset a ON a.device_id=d.device_id AND a.kind='source'"
            + " LEFT JOIN eq_atlas_display v ON v.device_id=d.device_id"
            + latest + " WHERE d.device_id IN (" + placeholders + ")", ids.toArray()));
    }

    // Same classification order as gridAtlas/catalogue.js. Never trust a caller-supplied type.
    private String equipmentKind(String id) {
        String[] kinds = {"wind","transformer","cabinet","generator","tower","gis","instrument",
                          "arrester","solar","storage","breaker","disconnect"};
        String[] patterns = {"风力|风机|风电|wind turbine","变压器|主变|transformer","配电柜|低压开关柜|GGD|switchboard",
            "发电机|alternator|generator","输电铁塔|杆塔|铁塔","GIS|气体绝缘组合电器","电流互感器","避雷器",
            "光伏组件|光伏板|太阳能板","储能柜|储能电池|电池簇","断路器","隔离开关|隔离刀闸"};
        Map<String,Object> record = db.queryForMap("SELECT device_type,device_name FROM eq_device WHERE device_id=?", id);
        for (String key : new String[]{"device_type","device_name"}) {
            String value = String.valueOf(record.get(key));
            for (int i = 0; i < kinds.length; i++) {
                if (java.util.regex.Pattern.compile(patterns[i], java.util.regex.Pattern.CASE_INSENSITIVE).matcher(value).find())
                    return kinds[i];
            }
        }
        return "";
    }

    @PostMapping("/display")
    @PreAuthorize(WRITE)
    @Transactional
    public AjaxResult display(@RequestBody Map<String,String> body) {
        String id = body.get("id");
        String revision = body.get("revision");
        if (revision == null || id == null) return error("缺少设备或版本");
        List<String> devices = db.queryForList("SELECT device_id FROM eq_device WHERE device_id=? FOR UPDATE", String.class, id);
        if (devices.isEmpty()) return error("设备不存在");
        List<String> current = db.queryForList("SELECT v.revision FROM eq_atlas_display v JOIN eq_atlas_asset a"
            + " ON v.device_id=a.device_id AND v.revision=a.revision WHERE v.device_id=?", String.class,id);
        if (!(current.isEmpty() ? "" : current.get(0)).equals(body.get("previous"))) return error("展示版本已变更，请刷新");
        if (revision.isEmpty()) db.update("DELETE FROM eq_atlas_display WHERE device_id=?",id);
        else {
            List<String> files = db.queryForList("SELECT revision FROM eq_atlas_asset WHERE device_id=? AND revision=? FOR UPDATE",
                String.class,id,revision);
            if (files.isEmpty()) return error("资产已更新，请重新预览");
            db.update("INSERT INTO eq_atlas_display(device_id,revision) VALUES(?,?) ON DUPLICATE KEY UPDATE revision=?",
                id,revision,revision);
        }
        return success();
    }

    @PostMapping("/slot")
    @PreAuthorize(WRITE)
    @Transactional
    public AjaxResult bind(@RequestBody Map<String,String> body) {
        String id = body.get("id");
        String slot = body.getOrDefault("slot", "");
        String previous = body.getOrDefault("previous", "");
        if (slot == null || (!slot.isEmpty() && !slot.matches(
            "(tower|gis|cabinet|storage)/0//|solar/0//[南北]排|(breaker|disconnect|transformer)/[12]//|(instrument|arrester)/[12]/[ABC]/"))) {
            return error("无效机位");
        }
        List<String> sites = db.queryForList("SELECT location FROM eq_device WHERE device_id=? FOR UPDATE", String.class, id);
        if (sites.isEmpty() || sites.get(0) == null || sites.get(0).trim().isEmpty()
            || !sites.get(0).equals(body.get("location"))) return error("设备位置已变更，请刷新");
        if (!slot.isEmpty() && !slot.startsWith(equipmentKind(id) + "/")) return error("设备类型与机位不匹配");
        String site = sites.get(0);
        db.update("DELETE b FROM eq_atlas_slot b JOIN eq_device d ON b.device_id=d.device_id"
            + " WHERE (b.device_id=? OR (b.station=? AND b.slot=?)) AND NOT (b.station <=> d.location)", id, site, slot);
        List<String> current = db.queryForList("SELECT slot FROM eq_atlas_slot WHERE device_id=?", String.class, id);
        if (!(current.isEmpty() ? "" : current.get(0)).equals(previous)) return error("机位已变更，请重试");
        try {
            if (slot.isEmpty()) db.update("DELETE FROM eq_atlas_slot WHERE device_id=?", id);
            else if (current.isEmpty()) db.update("INSERT INTO eq_atlas_slot VALUES(?,?,?)", id, site, slot);
            else db.update("UPDATE eq_atlas_slot SET slot=? WHERE device_id=?", slot, id);
            return success();
        } catch (DuplicateKeyException conflict) {
            return error("该机位已占用");
        }
    }

    @PostMapping("/asset")
    @PreAuthorize(WRITE)
    public AjaxResult upload(@RequestParam String id, @RequestParam String previous,
                             @RequestParam MultipartFile file) throws IOException {
        String name = file.getOriginalFilename();
        if (name == null || name.length() > 160 || name.contains("/") || name.contains("\\")
            || file.isEmpty() || file.getSize() > 8388608) return error("文件名无效或超过 8 MiB");
        if (!name.contains(".") || name.chars().anyMatch(Character::isISOControl)) return error("文件名无效");
        String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        byte[] bytes = file.getBytes();
        ByteBuffer header = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        String kind = "source";
        if ("glb".equals(ext)) {
            if (bytes.length < 20 || header.getInt() != 0x46546c67 || header.getInt() != 2
                || header.getInt() != bytes.length || header.getInt(16) != 0x4e4f534a) return error("无效 GLB");
            kind = "model";
        } else if (!ext.matches("step|stp|dwg|dxf")) return error("不支持的资产格式");
        if (kind.equals("source")) {
            String signature = new String(bytes, 0, Math.min(bytes.length, 1024), java.nio.charset.StandardCharsets.US_ASCII);
            boolean valid = ext.equals("dwg") ? signature.startsWith("AC10")
                : ext.equals("dxf") ? signature.contains("SECTION") || signature.startsWith("AutoCAD Binary DXF")
                : signature.contains("ISO-10303-21;");
            if (!valid) return error("图纸格式不符");
        }
        String rev = UUID.randomUUID().toString();
        try {
            int count = previous.isEmpty()
                ? db.update("INSERT INTO eq_atlas_asset SELECT device_id,?,?,?,? FROM eq_device WHERE device_id=?",
                    kind, name, rev, bytes, id)
                : db.update("UPDATE eq_atlas_asset SET filename=?,revision=?,payload=? WHERE device_id=? AND kind=? AND revision=?",
                    name, rev, bytes, id, kind, previous);
            if (count == 1) return success();
        } catch (DuplicateKeyException conflict) {
            return error("已有资产，请刷新");
        }
        return error("设备或资产已变更，请刷新");
    }

    @GetMapping("/asset")
    @PreAuthorize(READ)
    public ResponseEntity<byte[]> download(@RequestParam String id, @RequestParam String revision) {
        List<byte[]> files = db.queryForList("SELECT payload FROM eq_atlas_asset WHERE device_id=? AND revision=?",
            byte[].class, id, revision);
        if (files.isEmpty()) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().header("Content-Disposition","attachment").header("Cache-Control","no-store")
            .contentType(org.springframework.http.MediaType.APPLICATION_OCTET_STREAM).body(files.get(0));
    }
}
