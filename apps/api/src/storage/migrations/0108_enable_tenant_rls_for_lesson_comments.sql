-- Custom SQL migration file, put you code below! --

DO $$
BEGIN
  ALTER TABLE public.lesson_comments ENABLE ROW LEVEL SECURITY;

  BEGIN
    CREATE POLICY lesson_comments_tenant_isolation
      ON public.lesson_comments
      USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END;
END
$$;

