package br.com.blocolab.service;

import br.com.blocolab.domain.BlockchainSeedBlockEntity;
import br.com.blocolab.dto.ApiDtos.BlockHashRequest;
import br.com.blocolab.dto.ApiDtos.BlockHashResponse;
import br.com.blocolab.dto.ApiDtos.BlockPayload;
import br.com.blocolab.dto.ApiDtos.ChainResponse;
import br.com.blocolab.dto.ApiDtos.HashResponse;
import br.com.blocolab.dto.ApiDtos.InspectedBlockDto;
import br.com.blocolab.repository.BlockchainSeedBlockRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Objects;

@Service
public class BlockchainService {

    public static final String GENESIS_HASH = "0".repeat(64);
    private static final List<String> FALLBACK_CHAIN_DATA = List.of(
            "Aula iniciada",
            "Atividade entregue",
            "Participação registrada"
    );

    private final ObjectMapper objectMapper;
    private final BlockchainSeedBlockRepository seedBlockRepository;

    public BlockchainService(ObjectMapper objectMapper, BlockchainSeedBlockRepository seedBlockRepository) {
        this.objectMapper = objectMapper;
        this.seedBlockRepository = seedBlockRepository;
    }

    public String sha256(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashBytes = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashBytes);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("Algoritmo SHA-256 indisponível na JVM", ex);
        }
    }

    public String serializeBlock(BlockPayload block) {
        try {
            return objectMapper.writeValueAsString(block);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Falha ao serializar bloco para JSON canônico", ex);
        }
    }

    public String hashBlock(BlockPayload block) {
        return sha256(serializeBlock(block));
    }

    public int countHexChanges(String reference, String result) {
        if (reference == null || result == null) {
            return 0;
        }
        int limit = Math.min(reference.length(), result.length());
        int changes = Math.abs(reference.length() - result.length());
        for (int i = 0; i < limit; i++) {
            if (result.charAt(i) != reference.charAt(i)) {
                changes++;
            }
        }
        return changes;
    }

    public HashResponse calculateHash(String text, String referenceHash) {
        String hash = sha256(text);
        Integer changed = (referenceHash != null && referenceHash.length() == 64)
                ? countHexChanges(referenceHash.toLowerCase(), hash)
                : null;
        return new HashResponse(text, hash, changed);
    }

    public BlockHashResponse calculateBlockHash(BlockHashRequest request) {
        BlockPayload payload = new BlockPayload(
                request.index(),
                request.data(),
                request.previousHash(),
                request.nonce()
        );
        String serialized = serializeBlock(payload);
        String hash = sha256(serialized);
        Integer changed = (request.referenceHash() != null && request.referenceHash().length() == 64)
                ? countHexChanges(request.referenceHash().toLowerCase(), hash)
                : null;
        return new BlockHashResponse(
                payload.index(),
                payload.data(),
                payload.previousHash(),
                payload.nonce(),
                serialized,
                hash,
                changed
        );
    }

    @Transactional(readOnly = true)
    public ChainResponse createDefaultChain() {
        List<BlockchainSeedBlockEntity> seeds = seedBlockRepository.findAllByOrderByBlockIndexAsc();
        List<BlockPayload> blocks = new ArrayList<>();
        String previousHash = GENESIS_HASH;

        if (seeds.isEmpty()) {
            for (int i = 0; i < FALLBACK_CHAIN_DATA.size(); i++) {
                BlockPayload block = new BlockPayload(i + 1L, FALLBACK_CHAIN_DATA.get(i), previousHash, 0L);
                blocks.add(block);
                previousHash = hashBlock(block);
            }
        } else {
            for (BlockchainSeedBlockEntity seed : seeds) {
                BlockPayload block = new BlockPayload(
                        seed.getBlockIndex().longValue(),
                        seed.getData(),
                        previousHash,
                        seed.getNonce()
                );
                blocks.add(block);
                previousHash = hashBlock(block);
            }
        }

        return new ChainResponse(GENESIS_HASH, blocks, inspectChain(blocks));
    }

    public List<InspectedBlockDto> inspectChain(List<BlockPayload> blocks) {
        List<String> hashes = blocks.stream().map(this::hashBlock).toList();
        List<InspectedBlockDto> result = new ArrayList<>(blocks.size());
        boolean prefixIsValid = true;

        for (int i = 0; i < blocks.size(); i++) {
            BlockPayload block = blocks.get(i);
            String expectedPreviousHash = (i == 0) ? GENESIS_HASH : hashes.get(i - 1);
            boolean matchesPrevious = Objects.equals(block.previousHash(), expectedPreviousHash);
            prefixIsValid = prefixIsValid && matchesPrevious;

            result.add(new InspectedBlockDto(
                    block.index(),
                    block.data(),
                    block.previousHash(),
                    block.nonce(),
                    hashes.get(i),
                    expectedPreviousHash,
                    matchesPrevious,
                    prefixIsValid
            ));
        }

        return result;
    }
}
