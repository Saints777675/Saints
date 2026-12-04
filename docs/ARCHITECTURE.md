# Arquitetura da Saints

O Next.js cuida da experiência e dos serviços transacionais. PostgreSQL e Supabase Auth sustentam identidade, associação e RLS. O FastAPI valida a requisição encaminhada e mantém a inferência. O fluxo da 06.1 apenas acrescenta busca e operações de experiência por organização. Veja os [contratos e módulos](BACKEND_ARCHITECTURE.md), a [arquitetura da IA](ai/AI_ARCHITECTURE.md) e as [decisões incrementais](DECISIONS.md).
