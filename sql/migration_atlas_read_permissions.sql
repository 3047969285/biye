-- 仅增加可分配的读取权限。角色授权由管理员在若依后台完成。
INSERT INTO sys_menu (menu_name, parent_id, order_num, path, menu_type, visible, status, perms, create_time)
SELECT p.title, m.menu_id, p.seq, '#', 'F', '0', '0', p.permission_name, CURRENT_TIMESTAMP
FROM sys_menu m
JOIN (
    SELECT '设备列表' AS title, 1 AS seq, 'equipment:device:list' AS permission_name
    UNION ALL SELECT '设备详情', 2, 'equipment:device:query'
) p ON m.component = 'equipment/manage/index' AND m.menu_type = 'C'
WHERE NOT EXISTS (SELECT 1 FROM sys_menu s WHERE s.perms = p.permission_name);
