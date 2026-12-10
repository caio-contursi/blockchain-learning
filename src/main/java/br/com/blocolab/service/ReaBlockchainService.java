package br.com.blocolab.service;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ReaBlockchainService {

    public static final String GENESIS_HASH = "0".repeat(64);
    public static final int DEFAULT_DIFFICULTY = 4;
    private static final int MAX_MINE_ATTEMPTS = 2_500_000;
    // PLT-07 request caps for the public simulator API, set above what the Lab sends
    // (8 blocks, 5 peers, 2,000-character hash text, 1,500-character block data).
    static final int MAX_BLOCKS = 12;
    static final int MAX_PEERS = 6;
    static final int MAX_TXS = 50;
    static final int MAX_TEXT = 5_000;
    static final int MAX_DATA = 2_000;
    static final int MAX_FIELD = 128;

    private final ObjectMapper objectMapper;

    private SingleBlockResponse cachedDefaultBlock;
    private EvaluatedChainResponse cachedDefaultChain;
    private DistributedEvaluationResponse cachedDefaultDistributed;
    private DistributedEvaluationResponse cachedDefaultTokens;
    private DistributedEvaluationResponse cachedDefaultCoinbase;

    public ReaBlockchainService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @PostConstruct
    public void initSeeds() {
        // 1. Bloco único inicial minerado com 0000
        this.cachedDefaultBlock = mineSingleBlock(1, "", DEFAULT_DIFFICULTY);

        // 2. Cadeia de 5 blocos iniciais minerados com 0000
        List<EditableChainBlock> rawFiveBlocks = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            rawFiveBlocks.add(new EditableChainBlock(
                    i, 0, i == 1 ? GENESIS_HASH : "", "", null, List.of()
            ));
        }
        this.cachedDefaultChain = mineInChain(rawFiveBlocks, 0, true, DEFAULT_DIFFICULTY, false);

        // 3. Rede Distribuída (Peers A, B, C idênticos)
        List<EditableChainBlock> seededBlocks = toEditableList(this.cachedDefaultChain.blocks());
        this.cachedDefaultDistributed = evaluateDistributed(List.of(
                new PeerInput("peer-a", "Peer A", copyBlocks(seededBlocks)),
                new PeerInput("peer-b", "Peer B", copyBlocks(seededBlocks)),
                new PeerInput("peer-c", "Peer C", copyBlocks(seededBlocks))
        ), DEFAULT_DIFFICULTY, false);

        // 4. Tokens (Peers A, B, C com transferências clássicas REA pré-mineradas)
        List<EditableChainBlock> rawTokens = List.of(
                new EditableChainBlock(1, 0, GENESIS_HASH, null, null, List.of(
                        new TxItem("25.00", "Darcy", "Bingley"),
                        new TxItem("4.27", "Elizabeth", "Jane"),
                        new TxItem("19.22", "Wickham", "Lydia"),
                        new TxItem("106.44", "Lady Catherine", "Collins"),
                        new TxItem("6.42", "Charlotte", "Elizabeth")
                )),
                new EditableChainBlock(2, 0, "", null, null, List.of(
                        new TxItem("97.67", "Ripley", "Lambert"),
                        new TxItem("48.61", "Kane", "Ash"),
                        new TxItem("6.15", "Parker", "Dallas"),
                        new TxItem("10.44", "Hicks", "Newt")
                )),
                new EditableChainBlock(3, 0, "", null, null, List.of(
                        new TxItem("10.00", "Emily", "Jackson"),
                        new TxItem("5.00", "Madison", "Jackson"),
                        new TxItem("20.00", "Lucas", "Grace")
                )),
                new EditableChainBlock(4, 0, "", null, null, List.of(
                        new TxItem("62.19", "Rick", "Ilsa"),
                        new TxItem("276.15", "Victor Laszlo", "Ilsa"),
                        new TxItem("97.13", "Rick", "Sam")
                )),
                new EditableChainBlock(5, 0, "", null, null, List.of(
                        new TxItem("14.12", "Denise", "Edmund"),
                        new TxItem("413.78", "Katherine", "Audrey")
                ))
        );
        EvaluatedChainResponse minedTokens = mineInChain(rawTokens, 0, true, DEFAULT_DIFFICULTY, false);
        List<EditableChainBlock> seededTokens = toEditableList(minedTokens.blocks());
        this.cachedDefaultTokens = evaluateDistributed(List.of(
                new PeerInput("peer-a", "Peer A", copyBlocks(seededTokens)),
                new PeerInput("peer-b", "Peer B", copyBlocks(seededTokens)),
                new PeerInput("peer-c", "Peer C", copyBlocks(seededTokens))
        ), DEFAULT_DIFFICULTY, false);

        // 5. Coinbase & Saldos (Peers A, B, C com emissão Coinbase R$ 100.00 e saldos auditáveis)
        List<EditableChainBlock> rawCoinbase = List.of(
                new EditableChainBlock(1, 0, GENESIS_HASH, null, new CoinbaseItem("100.00", "Anders"), List.of()),
                new EditableChainBlock(2, 0, "", null, new CoinbaseItem("100.00", "Anders"), List.of(
                        new TxItem("10.00", "Anders", "Sophia"),
                        new TxItem("20.00", "Anders", "Lucas"),
                        new TxItem("15.00", "Anders", "Emily"),
                        new TxItem("15.00", "Anders", "Madison")
                )),
                new EditableChainBlock(3, 0, "", null, new CoinbaseItem("100.00", "Anders"), List.of(
                        new TxItem("10.00", "Emily", "Jackson"),
                        new TxItem("5.00", "Madison", "Jackson"),
                        new TxItem("20.00", "Lucas", "Grace")
                )),
                new EditableChainBlock(4, 0, "", null, new CoinbaseItem("100.00", "Anders"), List.of(
                        new TxItem("15.00", "Jackson", "Ryan"),
                        new TxItem("5.00", "Emily", "Madison"),
                        new TxItem("8.00", "Sophia", "Jackson")
                )),
                new EditableChainBlock(5, 0, "", null, new CoinbaseItem("100.00", "Sophia"), List.of(
                        new TxItem("2.00", "Jackson", "Alexander"),
                        new TxItem("6.00", "Ryan", "Carter"),
                        new TxItem("4.00", "Ryan", "Riley"),
                        new TxItem("9.95", "Grace", "Katherine")
                ))
        );
        EvaluatedChainResponse minedCoinbase = mineInChain(rawCoinbase, 0, true, DEFAULT_DIFFICULTY, true);
        List<EditableChainBlock> seededCoinbase = toEditableList(minedCoinbase.blocks());
        this.cachedDefaultCoinbase = evaluateDistributed(List.of(
                new PeerInput("peer-a", "Peer A", copyBlocks(seededCoinbase)),
                new PeerInput("peer-b", "Peer B", copyBlocks(seededCoinbase)),
                new PeerInput("peer-c", "Peer C", copyBlocks(seededCoinbase))
        ), DEFAULT_DIFFICULTY, true);
    }

    public AvalancheHashResponse evaluateHashAvalanche(String text, String referenceHash) {
        String safeText = text != null ? text : "";
        String hash = sha256(safeText);
        Integer hexChanges = null;
        Integer bitChanges = null;

        if (referenceHash != null && referenceHash.length() == 64) {
            String ref = referenceHash.toLowerCase();
            hexChanges = countHexDiff(ref, hash);
            bitChanges = countBitDiff(ref, hash);
        }

        return new AvalancheHashResponse(
                safeText,
                safeText.getBytes(StandardCharsets.UTF_8).length,
                hash,
                hexChanges,
                bitChanges
        );
    }

    public SingleBlockResponse getDefaultSingleBlock() {
        return cachedDefaultBlock;
    }

    public SingleBlockResponse inspectSingleBlock(long blockNumber, long nonce, String data, int difficulty) {
        int diff = clampDifficulty(difficulty);
        String prefix = "0".repeat(diff);
        CanonicalSingleBlock payload = new CanonicalSingleBlock(blockNumber, nonce, data != null ? data : "");
        String serialized = toJson(payload);
        String hash = sha256(serialized);
        return new SingleBlockResponse(
                blockNumber,
                nonce,
                payload.data(),
                diff,
                serialized,
                hash,
                hash.startsWith(prefix),
                0,
                0,
                0
        );
    }

    public SingleBlockResponse mineSingleBlock(long blockNumber, String data, int difficulty) {
        int diff = clampDifficulty(difficulty);
        String prefix = "0".repeat(diff);
        String safeData = data != null ? data : "";
        long startNs = System.nanoTime();
        MessageDigest digest = newSha256Digest();

        for (long nonce = 0; nonce <= MAX_MINE_ATTEMPTS; nonce++) {
            String serialized = "{\"blockNumber\":" + blockNumber
                    + ",\"nonce\":" + nonce
                    + ",\"data\":" + quoteJson(safeData) + "}";
            String hash = HexFormat.of().formatHex(digest.digest(serialized.getBytes(StandardCharsets.UTF_8)));
            if (hash.startsWith(prefix)) {
                long durationMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
                long attempts = nonce + 1;
                long hps = (attempts * 1000L) / durationMs;
                return new SingleBlockResponse(
                        blockNumber, nonce, safeData, diff, serialized, hash, true, attempts, durationMs, hps
                );
            }
        }
        throw new IllegalStateException("Limite de tentativas excedido ao minerar bloco.");
    }

    public EvaluatedChainResponse getDefaultChain() {
        return cachedDefaultChain;
    }

    public DistributedEvaluationResponse getDefaultDistributed() {
        return cachedDefaultDistributed;
    }

    public DistributedEvaluationResponse getDefaultTokens() {
        return cachedDefaultTokens;
    }

    public DistributedEvaluationResponse getDefaultCoinbase() {
        return cachedDefaultCoinbase;
    }

    public EvaluatedChainResponse evaluateChain(
            List<EditableChainBlock> blocks,
            int difficulty,
            boolean enforceBalances
    ) {
        int diff = clampDifficulty(difficulty);
        String prefix = "0".repeat(diff);
        List<EvaluatedChainBlock> evaluated = new ArrayList<>(blocks.size());
        Map<String, BigDecimal> balances = new LinkedHashMap<>();
        List<BalanceViolation> allViolations = new ArrayList<>();

        for (int i = 0; i < blocks.size(); i++) {
            EditableChainBlock raw = blocks.get(i);
            String effectivePrevious = (i == 0)
                    ? (raw.previousHash() != null && raw.previousHash().length() == 64 ? raw.previousHash() : GENESIS_HASH)
                    : evaluated.get(i - 1).hash();

            CanonicalChainBlock canonical = new CanonicalChainBlock(
                    raw.blockNumber(),
                    raw.nonce(),
                    effectivePrevious,
                    raw.data(),
                    raw.coinbase(),
                    raw.txs() != null ? raw.txs() : List.of()
            );
            String serialized = toJson(canonical);
            String hash = sha256(serialized);
            boolean powValid = hash.startsWith(prefix);

            List<BalanceViolation> blockViolations = new ArrayList<>();
            if (enforceBalances) {
                if (raw.coinbase() != null && raw.coinbase().to() != null && !raw.coinbase().to().isBlank()) {
                    BigDecimal reward = parseAmount(raw.coinbase().amount());
                    String miner = raw.coinbase().to().trim();
                    balances.put(miner, balances.getOrDefault(miner, BigDecimal.ZERO).add(reward));
                }
                List<TxItem> txs = raw.txs() != null ? raw.txs() : List.of();
                for (int txIdx = 0; txIdx < txs.size(); txIdx++) {
                    TxItem tx = txs.get(txIdx);
                    BigDecimal amount = parseAmount(tx.amount());
                    String from = tx.from() != null ? tx.from().trim() : "";
                    String to = tx.to() != null ? tx.to().trim() : "";
                    if (!from.isEmpty()) {
                        BigDecimal available = balances.getOrDefault(from, BigDecimal.ZERO);
                        BigDecimal updated = available.subtract(amount);
                        balances.put(from, updated);
                        if (updated.compareTo(BigDecimal.ZERO) < 0) {
                            BalanceViolation v = new BalanceViolation(
                                    raw.blockNumber(),
                                    txIdx,
                                    from,
                                    to,
                                    amount.setScale(2, RoundingMode.HALF_UP).toPlainString(),
                                    available.setScale(2, RoundingMode.HALF_UP).toPlainString()
                            );
                            blockViolations.add(v);
                            allViolations.add(v);
                        }
                    }
                    if (!to.isEmpty()) {
                        balances.put(to, balances.getOrDefault(to, BigDecimal.ZERO).add(amount));
                    }
                }
            }

            boolean solvent = blockViolations.isEmpty();
            evaluated.add(new EvaluatedChainBlock(
                    raw.blockNumber(),
                    raw.nonce(),
                    effectivePrevious,
                    raw.data(),
                    raw.coinbase(),
                    raw.txs() != null ? raw.txs() : List.of(),
                    serialized,
                    hash,
                    powValid,
                    solvent,
                    powValid && solvent,
                    blockViolations
            ));
        }

        Map<String, String> formattedBalances = new LinkedHashMap<>();
        balances.forEach((wallet, val) -> formattedBalances.put(wallet, val.setScale(2, RoundingMode.HALF_UP).toPlainString()));

        boolean allValid = evaluated.stream().allMatch(EvaluatedChainBlock::valid);
        String tipHash = evaluated.isEmpty() ? GENESIS_HASH : evaluated.get(evaluated.size() - 1).hash();

        return new EvaluatedChainResponse(
                diff,
                allValid,
                tipHash,
                evaluated,
                formattedBalances,
                allViolations,
                0,
                0
        );
    }

    public EvaluatedChainResponse mineInChain(
            List<EditableChainBlock> inputBlocks,
            int targetIndex,
            boolean cascade,
            int difficulty,
            boolean enforceBalances
    ) {
        if (targetIndex < 0 || targetIndex >= inputBlocks.size()) {
            throw new IllegalArgumentException("Índice de bloco inválido para mineração.");
        }
        int diff = clampDifficulty(difficulty);
        String prefix = "0".repeat(diff);
        List<EditableChainBlock> working = new ArrayList<>(copyBlocks(inputBlocks));
        MessageDigest digest = newSha256Digest();

        long startNs = System.nanoTime();
        long totalAttempts = 0;

        int endIndex = cascade ? working.size() - 1 : targetIndex;
        EvaluatedChainResponse currentEval = evaluateChain(working, diff, enforceBalances);

        for (int idx = targetIndex; idx <= endIndex; idx++) {
            EditableChainBlock raw = working.get(idx);
            String effectivePrev = (idx == 0)
                    ? (raw.previousHash() != null && raw.previousHash().length() == 64 ? raw.previousHash() : GENESIS_HASH)
                    : currentEval.blocks().get(idx - 1).hash();

            long foundNonce = raw.nonce();
            for (long nonce = 0; nonce <= MAX_MINE_ATTEMPTS; nonce++) {
                totalAttempts++;
                CanonicalChainBlock candidate = new CanonicalChainBlock(
                        raw.blockNumber(),
                        nonce,
                        effectivePrev,
                        raw.data(),
                        raw.coinbase(),
                        raw.txs() != null ? raw.txs() : List.of()
                );
                String serialized = toJson(candidate);
                String hash = HexFormat.of().formatHex(digest.digest(serialized.getBytes(StandardCharsets.UTF_8)));
                if (hash.startsWith(prefix)) {
                    foundNonce = nonce;
                    break;
                }
            }

            working.set(idx, new EditableChainBlock(
                    raw.blockNumber(),
                    foundNonce,
                    effectivePrev,
                    raw.data(),
                    raw.coinbase(),
                    raw.txs()
            ));
            currentEval = evaluateChain(working, diff, enforceBalances);
        }

        long durationMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
        return new EvaluatedChainResponse(
                currentEval.difficulty(),
                currentEval.allValid(),
                currentEval.tipHash(),
                currentEval.blocks(),
                currentEval.walletBalances(),
                currentEval.balanceViolations(),
                totalAttempts,
                durationMs
        );
    }

    public DistributedEvaluationResponse evaluateDistributed(
            List<PeerInput> peers,
            int difficulty,
            boolean enforceBalances
    ) {
        List<EvaluatedChainResponse> peerEvals = peers.stream()
                .map(peer -> evaluateChain(peer.blocks(), difficulty, enforceBalances))
                .toList();

        Map<String, Integer> tipFrequency = new LinkedHashMap<>();
        for (EvaluatedChainResponse eval : peerEvals) {
            if (eval.allValid()) {
                tipFrequency.merge(eval.tipHash(), 1, Integer::sum);
            }
        }

        String consensusHash = null;
        int consensusCount = 0;
        for (Map.Entry<String, Integer> entry : tipFrequency.entrySet()) {
            if (entry.getValue() > consensusCount) {
                consensusCount = entry.getValue();
                consensusHash = entry.getKey();
            }
        }

        int majorityThreshold = (peers.size() / 2) + 1;
        boolean hasMajority = consensusHash != null && consensusCount >= majorityThreshold;
        final String winningHash = hasMajority ? consensusHash : null;

        List<EvaluatedPeer> evaluatedPeers = new ArrayList<>(peers.size());
        for (int i = 0; i < peers.size(); i++) {
            PeerInput peer = peers.get(i);
            EvaluatedChainResponse eval = peerEvals.get(i);
            boolean inConsensus = winningHash != null && eval.allValid() && winningHash.equals(eval.tipHash());
            evaluatedPeers.add(new EvaluatedPeer(
                    peer.peerId(),
                    peer.peerName(),
                    eval.allValid(),
                    eval.tipHash(),
                    inConsensus,
                    eval.blocks(),
                    eval.walletBalances(),
                    eval.balanceViolations()
            ));
        }

        return new DistributedEvaluationResponse(
                clampDifficulty(difficulty),
                hasMajority,
                winningHash,
                consensusCount,
                peers.size(),
                evaluatedPeers
        );
    }

    public String sha256(String input) {
        return HexFormat.of().formatHex(newSha256Digest().digest(input.getBytes(StandardCharsets.UTF_8)));
    }

    private MessageDigest newSha256Digest() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 indisponível", ex);
        }
    }

    private int clampDifficulty(int difficulty) {
        if (difficulty < 1) return 1;
        if (difficulty > 4) return 4;
        return difficulty;
    }

    private BigDecimal parseAmount(String raw) {
        if (raw == null || raw.isBlank()) return BigDecimal.ZERO;
        try {
            String normalized = raw.trim().replace(",", ".");
            BigDecimal val = new BigDecimal(normalized);
            return val.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : val;
        } catch (NumberFormatException ex) {
            return BigDecimal.ZERO;
        }
    }

    private int countHexDiff(String a, String b) {
        int diff = 0;
        for (int i = 0; i < 64; i++) {
            if (a.charAt(i) != b.charAt(i)) diff++;
        }
        return diff;
    }

    private int countBitDiff(String hexA, String hexB) {
        try {
            byte[] bytesA = HexFormat.of().parseHex(hexA);
            byte[] bytesB = HexFormat.of().parseHex(hexB);
            int bits = 0;
            for (int i = 0; i < bytesA.length; i++) {
                bits += Integer.bitCount((bytesA[i] ^ bytesB[i]) & 0xFF);
            }
            return bits;
        } catch (IllegalArgumentException ex) {
            return 0;
        }
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Erro de serialização JSON", ex);
        }
    }

    private String quoteJson(String text) {
        return toJson(text);
    }

    private List<EditableChainBlock> toEditableList(List<EvaluatedChainBlock> blocks) {
        return blocks.stream()
                .map(b -> new EditableChainBlock(
                        b.blockNumber(), b.nonce(), b.previousHash(), b.data(), b.coinbase(), b.txs()
                ))
                .toList();
    }

    private List<EditableChainBlock> copyBlocks(List<EditableChainBlock> source) {
        return source.stream()
                .map(b -> new EditableChainBlock(
                        b.blockNumber(),
                        b.nonce(),
                        b.previousHash(),
                        b.data(),
                        b.coinbase() != null ? new CoinbaseItem(b.coinbase().amount(), b.coinbase().to()) : null,
                        b.txs() != null ? b.txs().stream().map(t -> new TxItem(t.amount(), t.from(), t.to())).toList() : List.of()
                ))
                .toList();
    }

    // ==================== DTOs do Simulador REA ====================

    @JsonPropertyOrder({"blockNumber", "nonce", "data"})
    public record CanonicalSingleBlock(long blockNumber, long nonce, String data) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonPropertyOrder({"blockNumber", "nonce", "previousHash", "data", "coinbase", "txs"})
    public record CanonicalChainBlock(
            long blockNumber,
            long nonce,
            String previousHash,
            String data,
            CoinbaseItem coinbase,
            List<TxItem> txs
    ) {
    }

    public record CoinbaseItem(@Size(max = MAX_FIELD) String amount, @Size(max = MAX_FIELD) String to) {
    }

    public record TxItem(@Size(max = MAX_FIELD) String amount, @Size(max = MAX_FIELD) String from,
                         @Size(max = MAX_FIELD) String to) {
    }

    public record AvalancheHashRequest(@Size(max = MAX_TEXT) String text, @Size(max = MAX_FIELD) String referenceHash) {
    }

    public record AvalancheHashResponse(
            String text,
            int byteLength,
            String hash,
            Integer hexChanges,
            Integer bitChanges
    ) {
    }

    public record SingleBlockInspectRequest(long blockNumber, long nonce, @Size(max = MAX_DATA) String data,
                                            Integer difficulty) {
    }

    public record SingleBlockMineRequest(long blockNumber, @Size(max = MAX_DATA) String data, Integer difficulty) {
    }

    public record SingleBlockResponse(
            long blockNumber,
            long nonce,
            String data,
            int difficulty,
            String serialized,
            String hash,
            boolean valid,
            long attempts,
            long durationMs,
            long hashesPerSecond
    ) {
    }

    public record EditableChainBlock(
            long blockNumber,
            long nonce,
            @Size(max = MAX_FIELD) String previousHash,
            @Size(max = MAX_DATA) String data,
            @Valid CoinbaseItem coinbase,
            @Size(max = MAX_TXS) List<@Valid @NotNull TxItem> txs
    ) {
    }

    public record BalanceViolation(
            long blockNumber,
            int txIndex,
            String from,
            String to,
            String attemptedAmount,
            String availableBefore
    ) {
    }

    public record EvaluatedChainBlock(
            long blockNumber,
            long nonce,
            String previousHash,
            String data,
            CoinbaseItem coinbase,
            List<TxItem> txs,
            String serialized,
            String hash,
            boolean powValid,
            boolean solvent,
            boolean valid,
            List<BalanceViolation> violations
    ) {
    }

    public record ChainEvaluateRequest(
            @NotEmpty @Size(max = MAX_BLOCKS) List<@Valid @NotNull EditableChainBlock> blocks,
            Integer difficulty,
            Boolean enforceBalances
    ) {
    }

    public record ChainMineRequest(
            @NotEmpty @Size(max = MAX_BLOCKS) List<@Valid @NotNull EditableChainBlock> blocks,
            int targetIndex,
            Boolean cascade,
            Integer difficulty,
            Boolean enforceBalances
    ) {
    }

    public record EvaluatedChainResponse(
            int difficulty,
            boolean allValid,
            String tipHash,
            List<EvaluatedChainBlock> blocks,
            Map<String, String> walletBalances,
            List<BalanceViolation> balanceViolations,
            long totalAttempts,
            long durationMs
    ) {
    }

    public record PeerInput(
            @Size(max = MAX_FIELD) String peerId,
            @Size(max = MAX_FIELD) String peerName,
            @NotEmpty @Size(max = MAX_BLOCKS) List<@Valid @NotNull EditableChainBlock> blocks
    ) {
    }

    public record DistributedEvaluateRequest(
            @NotEmpty @Size(max = MAX_PEERS) List<@Valid @NotNull PeerInput> peers,
            Integer difficulty,
            Boolean enforceBalances
    ) {
    }

    public record EvaluatedPeer(
            String peerId,
            String peerName,
            boolean allValid,
            String tipHash,
            boolean matchesConsensus,
            List<EvaluatedChainBlock> blocks,
            Map<String, String> walletBalances,
            List<BalanceViolation> balanceViolations
    ) {
    }

    public record DistributedEvaluationResponse(
            int difficulty,
            boolean hasMajority,
            String consensusHash,
            int consensusCount,
            int totalPeers,
            List<EvaluatedPeer> peers
    ) {
    }
}
