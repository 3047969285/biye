package com.ruoyi.web.controller.equipment;

import com.ruoyi.common.core.controller.BaseController;
import com.ruoyi.common.core.domain.AjaxResult;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class LinePowerController extends BaseController {
    private final JdbcTemplate db;

    public LinePowerController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping("/equipment/insight/lines")
    @PreAuthorize("@ss.hasPermi('equipment:device:list') and @ss.hasPermi('equipment:status:list')"
        + " and @ss.hasPermi('equipment:alertRecord:list')")
    @Transactional(readOnly = true)
    public AjaxResult lines(@RequestParam(value="page", defaultValue="1") int page) {
        if (page < 1 || page > 100000) return error("页码无效");
        var tables = db.queryForList("""
            select table_name from information_schema.tables where table_schema=database()
            and table_name in ('atlas_line_power','atlas_patrol_line')
            """, String.class);
        if (!tables.contains("atlas_patrol_line")) return success(List.of());
        int offset = (page - 1) * 500;
        if (!tables.contains("atlas_line_power")) {
            return success(db.queryForList("""
                select upstream,downstream from atlas_patrol_line
                order by upstream,downstream,line_name limit 500 offset ?
                """, offset));
        }
        return success(db.queryForList("""
            select l.upstream,l.downstream,p.active_mw as mw,p.rated_mw as rated,
            cast(p.alarm as unsigned) as alarm,
            timestampdiff(microsecond,p.sampled_at,now(3))/1000 as age
            from atlas_patrol_line l left join atlas_line_power p using(upstream,downstream,line_name)
            order by l.upstream,l.downstream,l.line_name limit 500 offset ?
            """, offset));
    }
}
