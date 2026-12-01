# Gera supabase/seed.sql com contas e negócios de exemplo (senha 123456).
# Uso: python3 scripts/gerar_seed.py > supabase/seed.sql
import json, uuid, urllib.parse

def cpf_gerar(seed):
    b=[int(x) for x in str(seed).zfill(9)[:9]]
    for n in (9,10):
        s=sum(b[i]*(n+1-i) for i in range(n)); d=(s*10)%11
        b.append(0 if d==10 else d)
    return ''.join(map(str,b))

def semana(dias,ini,fim,pi='',pf='',extra=None):
    h={str(d):{"ativo":d in dias,"inicio":ini,"fim":fim,"pausaIni":pi,"pausaFim":pf} for d in range(7)}
    for k,v in (extra or {}).items(): h[str(k)]=v
    return h
def sab(i,f): return {6:{"ativo":True,"inicio":i,"fim":f,"pausaIni":"","pausaFim":""}}

def amostra(h,label,k):
    a=f"hsl({h%360} 55% 55%)"; b=f"hsl({(h+40)%360} 60% 32%)"
    shape=['<circle cx="420" cy="200" r="150" fill="#fff" fill-opacity=".18"/>','<rect x="80" y="90" width="300" height="300" rx="40" fill="#fff" fill-opacity=".16" transform="rotate(-12 230 240)"/>','<path d="M0 470 Q150 330 300 430 T600 380 V600 H0Z" fill="#fff" fill-opacity=".18"/>','<circle cx="160" cy="180" r="90" fill="#fff" fill-opacity=".2"/><circle cx="420" cy="330" r="120" fill="#fff" fill-opacity=".12"/>'][k%4]
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/>{shape}<text x="40" y="540" font-family="Arial, sans-serif" font-size="44" font-weight="700" fill="#fff">{label}</text><text x="40" y="575" font-family="Arial, sans-serif" font-size="22" fill="#fff" fill-opacity=".8">Foto de exemplo</text></svg>'
    return 'data:image/svg+xml;charset=utf-8,'+urllib.parse.quote(svg,safe='')

P=[
 ('p1','Studio Ana Lima','Beleza','CE','Fortaleza','Rua Tibúrcio Cavalcante, 1200, Aldeota','Salão especializado em cortes femininos, coloração e unhas. Atendimento com hora marcada e produtos veganos.','(85) 9 9811-2030',[('Corte feminino',60,80),('Escova',45,50),('Manicure e pedicure',60,55),('Coloração',120,180)],semana([2,3,4,5],'09:00','19:00','12:00','13:00',sab('08:00','14:00')),('parcial',50,'studioanalima@pix.com'),(True,24),('Ana Lima','1987-06-05','ana@studioanalima.com','Cabeleireira')),
 ('p2','Paulo Mendes Fisioterapia','Saúde','CE','Fortaleza','Av. Santos Dumont, 3000, sala 504, Aldeota','Fisioterapia ortopédica e esportiva, pilates clínico. CREFITO-6 123456-F.','(85) 9 9722-4455',[('Avaliação fisioterapêutica',60,150),('Sessão de fisioterapia',50,120),('Pilates clínico',60,90)],semana([1,2,3,4,5],'07:00','17:00','12:00','14:00',{5:{"ativo":True,"inicio":"07:00","fim":"12:00","pausaIni":"","pausaFim":""}}),('parcial',30,'(85) 99722-4455'),(True,12),('Paulo Mendes','1982-11-17','paulo@fisio.com','Fisioterapeuta')),
 ('p3','Barbearia Dom Bigode','Beleza','CE','Juazeiro do Norte','Rua São Pedro, 450, Centro','Barbearia clássica com toalha quente e navalha. Cerveja gelada por conta da casa.','(88) 9 9633-7788',[('Corte masculino',30,35),('Barba',30,25),('Corte e barba',60,55)],semana([1,2,3,4,5,6],'08:00','20:00'),('nenhum',30,''),(True,24),('Rogério Alves','1979-03-08','rogerio@dombigode.com','Barbeiro')),
 ('p4','Pet Feliz Banho & Tosa','Pet','SP','São Paulo','Rua Augusta, 2100, Jardins','Banho, tosa higiênica e tosa na tesoura para cães e gatos. Leva e traz na região.','(11) 9 9544-1122',[('Banho porte pequeno',60,60),('Banho e tosa',90,95),('Tosa higiênica',30,40)],semana([1,2,3,4,5],'08:00','18:00','12:00','13:00',sab('08:00','13:00')),('nenhum',30,''),(True,24),('Fernanda Costa','1993-07-25','fernanda@petfeliz.com','Tosadora')),
 ('p5','Carla Nunes, aulas de inglês','Aulas','PE','Recife','Av. Boa Viagem, 3500, Boa Viagem','Aulas particulares de inglês para adultos, conversação e preparação para entrevistas. Também atende online.','(81) 9 9455-3344',[('Aula individual',60,90),('Conversação',30,50)],semana([1,2,3,4,5],'14:00','21:00'),('integral',100,'carla.nunes@pix.com'),(True,24),('Carla Nunes','1991-02-14','carla@ingles.com','Professora de inglês')),
 ('p8','Espaço Zen Massoterapia','Bem-estar','CE','Fortaleza','Rua Frederico Borges, 90, Varjota','Massagem relaxante, drenagem linfática e quick massage.','(85) 9 9188-6677',[('Massagem relaxante',60,130),('Drenagem linfática',60,140),('Quick massage',30,60)],semana([2,3,4,5,6],'10:00','20:00'),('integral',100,'espacozen@pix.com'),(False,24),('Juliana Prado','1989-10-03','juliana@espacozen.com','Massoterapeuta')),
 ('p9','Lente Viva Fotografia','Fotografia','CE','Fortaleza','Rua Dragão do Mar, 81, Praia de Iracema','Ensaios, aniversários, gestantes e fotos para redes sociais. Estúdio próprio ou externo.','(85) 9 9070-1188',[('Ensaio em estúdio (1h)',60,350),('Ensaio externo (2h)',120,600),('Fotos de produto (10 fotos)',90,280)],semana([2,3,4,5,6],'09:00','18:00','12:00','13:00'),('parcial',30,'lenteviva@pix.com'),(True,24),('Renata Bezerra','1992-05-11','renata@lenteviva.com','Fotógrafa')),
]
TEMAS={'Beleza':['Corte','Coloração','Unhas','Penteado'],'Saúde':['Consultório','Atendimento','Equipamentos','Recepção'],'Bem-estar':['Sala de massagem','Ambiente','Óleos','Relaxamento'],'Pet':['Banho','Tosa','Antes e depois','Espaço pet'],'Aulas':['Sala de aula','Material','Aula online','Turma'],'Fotografia':['Ensaio','Retrato','Produto','Evento']}
C=[('c1','Maria Souza','1990-04-12','CE','Fortaleza','(85) 9 8888-1234','maria@exemplo.com','Professora'),
   ('c2','João Lima','1985-09-30','PE','Recife','(81) 9 7777-4321','joao@exemplo.com','Engenheiro civil'),
   ('c3','Beatriz Rocha','1998-01-22','SP','São Paulo','(11) 9 6666-5678','bia@exemplo.com','Designer gráfica')]

ids={}
def q(s): return "'"+str(s).replace("'","''")+"'"
out=["-- Dados de exemplo (gerado por scripts/gerar_seed.py). Todas as senhas: 123456",
"create or replace function pg_temp.usuario(p_id uuid, p_email text, meta jsonb) returns void language sql as $$",
"  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)",
"  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email, extensions.crypt('123456', extensions.gen_salt('bf')), now(), '{\"provider\":\"email\",\"providers\":[\"email\"]}', meta, now(), now(), '', '', '', '');",
"  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)",
"  values (gen_random_uuid(), p_id, p_id::text, jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true), 'email', now(), now(), now());",
"$$;",
"-- próximo dia (a partir de hoje + n) em que o negócio atende; dir = -1 procura para trás",
"create or replace function pg_temp.dia(f uuid, n int, dir int default 1) returns date language plpgsql as $$",
"declare d date := (now() at time zone 'America/Sao_Paulo')::date + n; h jsonb; i int;",
"begin select horarios into h from public.fornecedores where id = f;",
"  for i in 1..14 loop if ((h->(extract(dow from d)::int)::text)->>'ativo')::boolean then return d; end if; d := d + dir; end loop; return d; end $$;",
]
cpfn=123456780
for c in C:
    cpfn+=1111; u=str(uuid.uuid5(uuid.NAMESPACE_URL,'demo-'+c[0])); ids[c[0]]=u
    meta={"nome":c[1],"nascimento":c[2],"uf":c[3],"cidade":c[4],"telefone":c[5],"profissao":c[7],"cpf":cpf_gerar(cpfn),"tipo":"cliente"}
    out.append(f"select pg_temp.usuario({q(u)}, {q(c[6])}, {q(json.dumps(meta,ensure_ascii=False))}::jsonb);")
for pi,p in enumerate(P):
    (pid,nome,cat,uf,cid,end,desc,tel,svcs,hor,pag,rem,dono)=p
    cpfn+=1111; u=str(uuid.uuid5(uuid.NAMESPACE_URL,'demo-c'+pid)); ids['c'+pid]=u
    meta={"nome":dono[0],"nascimento":dono[1],"uf":uf,"cidade":cid,"telefone":tel,"profissao":dono[3],"cpf":cpf_gerar(cpfn),"tipo":"prof","negocio":nome,"categoria":cat,"endereco":end}
    out.append(f"select pg_temp.usuario({q(u)}, {q(dono[2])}, {q(json.dumps(meta,ensure_ascii=False))}::jsonb);")
    tm=TEMAS.get(cat,['Trabalho']*4); cats=[tm[0],tm[1]]
    out.append(f"update public.fornecedores set descricao={q(desc)}, horarios={q(json.dumps(hor))}::jsonb, pag_modo={q(pag[0])}, pag_percentual={pag[1]}, pix={q(pag[2])}, rem_permite={'true' if rem[0] else 'false'}, rem_horas={rem[1]}, port_cats=array[{q(cats[0])},{q(cats[1])}] where dono_id={q(u)};")
    for i,(n,d,pr) in enumerate(svcs):
        sid=str(uuid.uuid5(uuid.NAMESPACE_URL,f'demo-{pid}-s{i}')); ids[f'{pid}s{i}']=sid
        out.append(f"insert into public.servicos (id, fornecedor_id, nome, duracao, preco, ordem) select {q(sid)}, id, {q(n)}, {d}, {pr}, {i} from public.fornecedores where dono_id={q(u)};")
    h=(pi*47)%360
    for k,t in enumerate(tm):
        out.append(f"insert into public.portfolio (fornecedor_id, url, categoria, ordem) select id, {q(amostra(h+k*18,t,k))}, {q(cats[k%2])}, {k} from public.fornecedores where dono_id={q(u)};")

# reservas: (fornecedor, cliente, servico idx, dia, hora, status, direção)
B=[('p1','c1',0,1,'10:00','ativa',1),('p2','c1',1,2,'08:00','ativa',1),('p8','c1',0,4,'15:00','pendente',1),
   ('p1','c1',2,-10,'14:00','ativa',-1),('p2','c1',0,-6,'09:00','ativa',-1),
   ('p1','c3',1,1,'15:00','ativa',1),('p1','c2',3,2,'09:00','pendente',1),('p1','c1',1,3,'16:00','cancelada',1),
   ('p5','c2',0,1,'18:00','ativa',1),('p4','c3',1,2,'09:00','ativa',1),('p3','c1',2,5,'17:00','ativa',1),
   ('p8','cp1',1,2,'18:00','ativa',1),('p2','cp8',1,3,'10:00','ativa',1),('p1',None,0,2,'16:00','ativa',1)]
for (pid,cid,si,off,hr,st,dr) in B:
    sid=ids[f'{pid}s{si}']; dono=ids['c'+pid]
    cli=q(ids[cid]) if cid else 'null'
    av_n="'Rita Gomes'" if not cid else 'null'; av_t="'(85) 9 9123-0000'" if not cid else 'null'
    out.append(f"""insert into public.reservas (fornecedor_id, cliente_id, avulso_nome, avulso_tel, servico_id, servico, duracao, preco, data, hora, status, exigido, pago, expira_em)
select f.id, {cli}, {av_n}, {av_t}, s.id, s.nome, s.duracao, s.preco, pg_temp.dia(f.id, {off}, {dr}), {q(hr)}, {q(st)},
  public._exigido(f, s.preco), case when {q(st)}='pendente' then 0 else public._exigido(f, s.preco) end,
  case when {q(st)}='pendente' then now() + interval '22 minutes' end
from public.fornecedores f join public.servicos s on s.id={q(sid)} where f.dono_id={q(dono)};""")
print('\n'.join(out))
