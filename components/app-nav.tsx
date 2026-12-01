"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  BarChart3,
  Bell,
  House,
  KeyRound,
  Landmark,
  Loader2,
  LogOut,
  QrCode,
  ReceiptText,
  Send,
  Shield,
  UserRound,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar"
import { apiAuth, useUsuarioAtivo } from "@/lib/api"

const gruposNavegacao = [
  {
    titulo: "Principal",
    itens: [
      { href: "/dashboard", label: "Início", icon: House },
      { href: "/extrato", label: "Extrato e Histórico", icon: ReceiptText },
      { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
    ],
  },
  {
    titulo: "Operações PIX",
    itens: [
      { href: "/transferir", label: "Transferir PIX", icon: Send },
      { href: "/receber", label: "Receber PIX", icon: QrCode },
    ],
  },
  {
    titulo: "Conta e Segurança",
    itens: [
      { href: "/chaves", label: "Chaves PIX", icon: KeyRound },
      { href: "/contas", label: "Minhas Contas", icon: Landmark },
      { href: "/seguranca", label: "Segurança e Limites", icon: Shield },
      { href: "/notificacoes", label: "Notificações", icon: Bell },
      { href: "/perfil", label: "Meu Perfil", icon: UserRound },
    ],
  },
]

function SidebarGruposLista({ pathname }: { pathname: string | null }) {
  const { setOpenMobile } = useSidebar()

  return (
    <>
      {gruposNavegacao.map((grupo) => (
        <SidebarGroup key={grupo.titulo}>
          <SidebarGroupLabel>{grupo.titulo}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {grupo.itens.map(({ href, label, icon: Icon }) => {
                const ativo =
                  pathname === href ||
                  (href === "/extrato" && Boolean(pathname?.startsWith("/transacoes")))
                return (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton
                      isActive={ativo}
                      tooltip={label}
                      render={
                        <Link
                          href={href}
                          aria-current={ativo ? "page" : undefined}
                          onClick={() => setOpenMobile(false)}
                        />
                      }
                    >
                      <Icon />
                      <span>{label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  )
}

function SidebarGruposAtivos() {
  const pathname = usePathname()
  return <SidebarGruposLista pathname={pathname} />
}

export function AppSidebar() {
  const router = useRouter()
  const { setOpenMobile } = useSidebar()
  const usuario = useUsuarioAtivo()
  const [saindo, setSaindo] = useState(false)
  const inicial = usuario.nome?.trim()?.[0]?.toUpperCase() || "U"

  async function handleLogout() {
    if (saindo) return
    setSaindo(true)
    setOpenMobile(false)
    await apiAuth.logout()
    router.replace("/login")
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="Projeto PIX"
              render={<Link href="/dashboard" onClick={() => setOpenMobile(false)} />}
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary font-bold text-sidebar-primary-foreground">
                ◆
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">Projeto PIX</span>
                <span className="truncate text-xs text-muted-foreground">Sistema Bancário</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <Suspense fallback={<SidebarGruposLista pathname={null} />}>
          <SidebarGruposAtivos />
        </Suspense>
      </SidebarContent>

      <SidebarSeparator />

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={`${usuario.nome} (${usuario.email})`}
              render={<Link href="/perfil" onClick={() => setOpenMobile(false)} />}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-foreground">
                {inicial}
              </span>
              <div className="grid flex-1 text-left text-xs leading-tight">
                <span className="truncate font-medium">{usuario.nome}</span>
                <span className="truncate text-[11px] text-muted-foreground">
                  {usuario.email}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <SidebarMenuButton
              type="button"
              tooltip="Sair da conta"
              disabled={saindo}
              onClick={handleLogout}
              className="text-muted-foreground hover:text-destructive"
            >
              {saindo ? <Loader2 className="animate-spin" /> : <LogOut />}
              <span>{saindo ? "Saindo..." : "Sair da conta"}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}

export { AppSidebar as AppNav }
