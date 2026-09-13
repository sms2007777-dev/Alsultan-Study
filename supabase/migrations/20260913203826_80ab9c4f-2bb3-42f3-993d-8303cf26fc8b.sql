REVOKE ALL ON FUNCTION public.admin_reply_case(uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_transfer_case(uuid,uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_case(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reply_case(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_transfer_case(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_case(uuid,text) TO authenticated;