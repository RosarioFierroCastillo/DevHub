# Stage 1: Restore & Publish .NET 8 LTS API
FROM mcr.microsoft.com/dotnet/sdk:8.0.404-alpine3.20 AS build
WORKDIR /src

COPY apps/api/Platform.sln ./
COPY apps/api/src/Platform.Api/Platform.Api.csproj src/Platform.Api/
RUN dotnet restore src/Platform.Api/Platform.Api.csproj

COPY apps/api/src/Platform.Api/ src/Platform.Api/
RUN dotnet publish src/Platform.Api/Platform.Api.csproj \
    --configuration Release \
    --no-restore \
    --output /app/publish \
    /p:UseAppHost=false

# Stage 2: Hardened non-root runtime image
FROM mcr.microsoft.com/dotnet/aspnet:8.0.11-alpine3.20 AS runtime
WORKDIR /app

# The project sets InvariantGlobalization=false, which needs ICU; Alpine images do not include it
RUN apk add --no-cache icu-libs

ENV ASPNETCORE_URLS=http://+:8080 \
    DOTNET_RUNNING_IN_CONTAINER=true \
    DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=false \
    DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish ./

USER $APP_UID
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health/live || exit 1

ENTRYPOINT ["dotnet", "Platform.Api.dll"]
